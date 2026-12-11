//// Unit and attack tests for the AgentVault rules.
////
//// Every attack test is a `fail` test: it passes only if the validator rejects
//// the transaction. Each one starts from a valid agent payment and changes one
//// thing.

use agent_vault/rules.{
  AgentPay, Deposit, Revoke, Update, VaultDatum, period_end_of, validate_close,
  validate_create, validate_spend, vault_token_name,
}
use aiken/fuzz
use aiken/interval
use cardano/address.{Address, VerificationKey}
use cardano/assets.{Assets}
use cardano/certificate.{RegisterCredential}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}

// ----------------------------------------------------------------- fixtures

const owner = #"0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a"

const agent = #"0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b"

const service = #"0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c"

const attacker = #"0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d0d"

/// Hash of the agent_vault script: vault address and NFT policy id.
const policy = #"0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e0e"

const day = 86_400_000

/// A time 1 s after the start of a day-long period.
const now = 20_000 * 86_400_000 + 1_000

const seed =
  OutputReference {
    transaction_id: #"1111111111111111111111111111111111111111111111111111111111111111",
    output_index: 3,
  }

const vault_ref =
  OutputReference {
    transaction_id: #"2222222222222222222222222222222222222222222222222222222222222222",
    output_index: 0,
  }

const funded = 100_000_000

const fee = 200_000

/// What a payment is charged on top of the payout: the fee cap.
const max_fee = 1_000_000

fn name() {
  vault_token_name(seed)
}

fn vault_address() -> Address {
  address.from_script(policy)
}

fn service_address() -> Address {
  address.from_verification_key(service)
}

fn rules() -> VaultDatum {
  VaultDatum {
    owner,
    agent,
    allowed: [service_address()],
    period_ms: day,
    max_spend: 50_000_000,
    max_fee,
    period_end: 0,
    spent: 0,
  }
}

fn nft() -> Assets {
  assets.from_asset(policy, name(), 1)
}

fn vault_output(lovelace: Int, datum: VaultDatum) -> Output {
  Output {
    address: vault_address(),
    value: assets.merge(assets.from_lovelace(lovelace), nft()),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn vault_input(lovelace: Int, datum: VaultDatum) -> Input {
  Input { output_reference: vault_ref, output: vault_output(lovelace, datum) }
}

fn pay_to(address: Address, lovelace: Int) -> Output {
  Output {
    address,
    value: assets.from_lovelace(lovelace),
    datum: NoDatum,
    reference_script: None,
  }
}

fn key_input(index: Int, key: ByteArray, lovelace: Int) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"3333333333333333333333333333333333333333333333333333333333333333",
      output_index: index,
    },
    output: pay_to(address.from_verification_key(key), lovelace),
  }
}

/// The agent pays `amount` to the service from a fresh vault, within budget.
fn agent_pays(amount: Int) -> Transaction {
  let current = rules()
  let next =
    VaultDatum {
      ..current,
      period_end: period_end_of(now, day),
      spent: amount + max_fee,
    }
  Transaction {
    ..transaction.placeholder,
    inputs: [vault_input(funded, current)],
    outputs: [
      pay_to(service_address(), amount),
      vault_output(funded - amount - fee, next),
    ],
    fee,
    validity_range: interval.between(now, now + 600_000),
    extra_signatories: [agent],
  }
}

fn check(tx: Transaction, action) -> Bool {
  expect [Input { output: Output { datum: InlineDatum(raw), .. }, .. }, ..] =
    tx.inputs
  expect current: VaultDatum = raw
  validate_spend(tx, vault_ref, current, action)
}

// --------------------------------------------------------------- agent pays

test agent_pays_within_budget() {
  check(agent_pays(5_000_000), AgentPay)
}

test agent_pays_exactly_the_whole_budget() {
  check(agent_pays(50_000_000 - max_fee), AgentPay)
}

/// Any payment fits the budget iff payment + fee cap <= max_spend.
test budget_holds_for_any_amount(amount via fuzz.int_between(1, 99_000_000)) {
  let tx = agent_pays(amount)
  if amount + max_fee <= 50_000_000 {
    check(tx, AgentPay)
  } else {
    !check(tx, AgentPay)
  }
}

test budget_accumulates_in_the_same_period() fail {
  // 45 ADA were already spent today: 5 ADA + the fee cap goes over 50 ADA.
  let earlier =
    VaultDatum { ..rules(), period_end: period_end_of(now, day), spent: 45_000_000 }
  let tx = agent_pays(5_000_000)
  let next = VaultDatum { ..earlier, spent: 45_000_000 + 5_000_000 + max_fee }
  check(
    Transaction {
      ..tx,
      inputs: [vault_input(funded, earlier)],
      outputs: [
        pay_to(service_address(), 5_000_000),
        vault_output(funded - 5_000_000 - fee, next),
      ],
    },
    AgentPay,
  )
}

test budget_resets_in_a_new_period() {
  // 45 ADA were spent in the previous period: today starts from zero.
  let yesterday =
    VaultDatum {
      ..rules(),
      period_end: period_end_of(now - day, day),
      spent: 45_000_000,
    }
  let next =
    VaultDatum {
      ..yesterday,
      period_end: period_end_of(now, day),
      spent: 5_000_000 + max_fee,
    }
  let tx = agent_pays(5_000_000)
  check(
    Transaction {
      ..tx,
      inputs: [vault_input(funded, yesterday)],
      outputs: [
        pay_to(service_address(), 5_000_000),
        vault_output(funded - 5_000_000 - fee, next),
      ],
    },
    AgentPay,
  )
}

// ----------------------------------------------------------- attack: budget

test attack_exceeds_budget_in_one_payment() fail {
  check(agent_pays(60_000_000), AgentPay)
}

test attack_underreports_spent() fail {
  // The agent pays but writes `spent: 0` back, to reuse the budget.
  let tx = agent_pays(5_000_000)
  let lie = VaultDatum { ..rules(), period_end: period_end_of(now, day), spent: 0 }
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(service_address(), 5_000_000),
        vault_output(funded - 5_000_000 - fee, lie),
      ],
    },
    AgentPay,
  )
}

test attack_charges_actual_fee_instead_of_cap() fail {
  // The agent records payout + actual fee (0.2 ADA) instead of payout + cap.
  let tx = agent_pays(5_000_000)
  let cheaper =
    VaultDatum {
      ..rules(),
      period_end: period_end_of(now, day),
      spent: 5_000_000 + fee,
    }
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(service_address(), 5_000_000),
        vault_output(funded - 5_000_000 - fee, cheaper),
      ],
    },
    AgentPay,
  )
}

test attack_validity_spans_two_periods() fail {
  // A range reaching into tomorrow could charge today's budget twice.
  let tx = agent_pays(5_000_000)
  check(
    Transaction {
      ..tx,
      validity_range: interval.between(now, period_end_of(now, day) + 1_000),
    },
    AgentPay,
  )
}

test attack_open_ended_validity() fail {
  let tx = agent_pays(5_000_000)
  check(Transaction { ..tx, validity_range: interval.after(now) }, AgentPay)
}

// ------------------------------------------------- attack: where money goes

test attack_pays_address_outside_allow_list() fail {
  // Prompt injection: "send it to this address instead".
  let tx = agent_pays(5_000_000)
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(address.from_verification_key(attacker), 5_000_000),
        vault_output(
          funded - 5_000_000 - fee,
          VaultDatum {
            ..rules(),
            period_end: period_end_of(now, day),
            spent: 5_000_000 + max_fee,
          },
        ),
      ],
    },
    AgentPay,
  )
}

test attack_allowed_key_with_attacker_stake() fail {
  // Same payment key as the service, but the attacker's stake credential:
  // addresses are matched in full.
  let tx = agent_pays(5_000_000)
  let look_alike =
    address.from_verification_key(service)
      |> address.with_delegation_key(attacker)
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(look_alike, 5_000_000),
        vault_output(
          funded - 5_000_000 - fee,
          VaultDatum {
            ..rules(),
            period_end: period_end_of(now, day),
            spent: 5_000_000 + max_fee,
          },
        ),
      ],
    },
    AgentPay,
  )
}

test attack_change_output_to_agent() fail {
  // Issue #103 style leak: a "change" output to the agent, even within budget.
  let tx = agent_pays(5_000_000)
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(service_address(), 5_000_000),
        pay_to(address.from_verification_key(agent), 1_000_000),
        vault_output(
          funded - 6_000_000 - fee,
          VaultDatum {
            ..rules(),
            period_end: period_end_of(now, day),
            spent: 6_000_000 + max_fee,
          },
        ),
      ],
    },
    AgentPay,
  )
}

test attack_second_output_at_the_script() fail {
  // Park funds in a look-alike UTxO at the script (other stake key, attacker
  // as owner in its datum) to take them back later with `Revoke`.
  let tx = agent_pays(5_000_000)
  let parked =
    Output {
      address: address.from_script(policy) |> address.with_delegation_key(attacker),
      value: assets.from_lovelace(1_000_000),
      datum: InlineDatum(VaultDatum { ..rules(), owner: attacker }),
      reference_script: None,
    }
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(service_address(), 5_000_000),
        parked,
        vault_output(
          funded - 6_000_000 - fee,
          VaultDatum {
            ..rules(),
            period_end: period_end_of(now, day),
            spent: 6_000_000 + max_fee,
          },
        ),
      ],
    },
    AgentPay,
  )
}

test attack_treasury_donation() fail {
  // Value leaving outside the outputs (issue #103).
  let tx = agent_pays(5_000_000)
  check(Transaction { ..tx, treasury_donation: Some(1_000_000) }, AgentPay)
}

test attack_registration_deposit() fail {
  // A stake registration takes a deposit the attacker can refund later
  // (issue #103).
  let tx = agent_pays(5_000_000)
  check(
    Transaction {
      ..tx,
      certificates: [
        RegisterCredential { credential: VerificationKey(attacker), deposit: Never },
      ],
    },
    AgentPay,
  )
}

test attack_fee_above_cap() fail {
  // Burn the budget on fees: 2 ADA fee > 1 ADA cap, even within budget.
  let big_fee = 2_000_000
  let tx = agent_pays(5_000_000)
  check(
    Transaction {
      ..tx,
      fee: big_fee,
      outputs: [
        pay_to(service_address(), 5_000_000),
        vault_output(
          funded - 5_000_000 - big_fee,
          VaultDatum {
            ..rules(),
            period_end: period_end_of(now, day),
            spent: 5_000_000 + max_fee,
          },
        ),
      ],
    },
    AgentPay,
  )
}

// --------------------------------------------- attack: who signs, the rules

test attack_not_signed_by_agent() fail {
  let tx = agent_pays(5_000_000)
  check(Transaction { ..tx, extra_signatories: [attacker] }, AgentPay)
}

test attack_no_signature() fail {
  let tx = agent_pays(5_000_000)
  check(Transaction { ..tx, extra_signatories: [] }, AgentPay)
}

test attack_agent_adds_itself_to_allow_list() fail {
  let tx = agent_pays(5_000_000)
  let next =
    VaultDatum {
      ..rules(),
      allowed: [service_address(), address.from_verification_key(attacker)],
      period_end: period_end_of(now, day),
      spent: 5_000_000 + max_fee,
    }
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(service_address(), 5_000_000),
        vault_output(funded - 5_000_000 - fee, next),
      ],
    },
    AgentPay,
  )
}

test attack_agent_raises_its_limit() fail {
  let tx = agent_pays(5_000_000)
  let next =
    VaultDatum {
      ..rules(),
      max_spend: 1_000_000_000,
      period_end: period_end_of(now, day),
      spent: 5_000_000 + max_fee,
    }
  check(
    Transaction {
      ..tx,
      outputs: [
        pay_to(service_address(), 5_000_000),
        vault_output(funded - 5_000_000 - fee, next),
      ],
    },
    AgentPay,
  )
}

test attack_agent_drops_the_vault_nft() fail {
  // No continuation: the whole vault is gone.
  let tx = agent_pays(5_000_000)
  check(
    Transaction { ..tx, outputs: [pay_to(service_address(), 5_000_000)] },
    AgentPay,
  )
}

test attack_two_vaults_one_payment() fail {
  // Double satisfaction: two vault inputs share one continuation.
  let tx = agent_pays(5_000_000)
  let other =
    Input {
      output_reference: OutputReference { ..vault_ref, output_index: 1 },
      output: vault_output(funded, rules()),
    }
  check(Transaction { ..tx, inputs: [vault_input(funded, rules()), other] }, AgentPay)
}

test attack_mints_under_vault_policy() fail {
  let tx = agent_pays(5_000_000)
  check(
    Transaction { ..tx, mint: assets.from_asset(policy, "fake", 1) },
    AgentPay,
  )
}

// ------------------------------------------------------- owner: deposit/update

fn owner_tx(next: Output) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [vault_input(funded, rules()), key_input(0, owner, 20_000_000)],
    outputs: [next],
    fee,
    extra_signatories: [owner],
  }
}

test owner_deposits() {
  check(owner_tx(vault_output(funded + 10_000_000, rules())), Deposit)
}

test attack_agent_deposit_rewrites_rules() fail {
  let tx =
    owner_tx(
      vault_output(funded + 10_000_000, VaultDatum { ..rules(), agent: attacker }),
    )
  check(tx, Deposit)
}

test attack_deposit_takes_money_out() fail {
  check(owner_tx(vault_output(funded - 10_000_000, rules())), Deposit)
}

test attack_deposit_not_signed_by_owner() fail {
  let tx = owner_tx(vault_output(funded + 10_000_000, rules()))
  check(Transaction { ..tx, extra_signatories: [agent] }, Deposit)
}

test owner_rotates_agent_key() {
  check(
    owner_tx(vault_output(funded, VaultDatum { ..rules(), agent: attacker })),
    Update,
  )
}

test attack_agent_updates_rules() fail {
  let tx =
    owner_tx(vault_output(funded, VaultDatum { ..rules(), max_spend: 999 }))
  check(Transaction { ..tx, extra_signatories: [agent] }, Update)
}

test attack_update_to_broken_rules() fail {
  check(
    owner_tx(vault_output(funded, VaultDatum { ..rules(), period_ms: 0 })),
    Update,
  )
}

test attack_update_adds_junk_token() fail {
  let junk =
    Output {
      ..vault_output(funded, rules()),
      value: assets.merge(
        vault_output(funded, rules()).value,
        assets.from_asset(attacker, "junk", 1),
      ),
    }
  check(owner_tx(junk), Update)
}

// -------------------------------------------------------------- owner: revoke

fn revoke_tx(signer: ByteArray, burn: Int) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [vault_input(funded, rules())],
    outputs: [pay_to(address.from_verification_key(owner), funded - fee)],
    mint: assets.from_asset(policy, name(), burn),
    fee,
    extra_signatories: [signer],
  }
}

test owner_revokes_and_burns() {
  let tx = revoke_tx(owner, -1)
  and {
    check(tx, Revoke),
    validate_close(tx, policy),
  }
}

test attack_agent_revokes() fail {
  check(revoke_tx(agent, -1), Revoke)
}

test attack_revoke_keeps_the_nft() fail {
  let tx = revoke_tx(owner, -1)
  check(Transaction { ..tx, mint: assets.zero }, Revoke)
}

test attack_close_mints_instead() fail {
  validate_close(revoke_tx(owner, 1), policy)
}

test stray_utxo_returns_to_its_owner() {
  // Lovelace sent straight to the script, without a vault NFT.
  let stray =
    Input {
      output_reference: vault_ref,
      output: Output {
        address: vault_address(),
        value: assets.from_lovelace(5_000_000),
        datum: InlineDatum(rules()),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..transaction.placeholder,
      inputs: [stray],
      outputs: [pay_to(address.from_verification_key(owner), 4_800_000)],
      fee,
      extra_signatories: [owner],
    }
  validate_spend(tx, vault_ref, rules(), Revoke)
}

test attack_agent_pays_from_stray_utxo() fail {
  let stray =
    Input {
      output_reference: vault_ref,
      output: Output {
        address: vault_address(),
        value: assets.from_lovelace(5_000_000),
        datum: InlineDatum(rules()),
        reference_script: None,
      },
    }
  let tx = agent_pays(1_000_000)
  validate_spend(Transaction { ..tx, inputs: [stray] }, vault_ref, rules(), AgentPay)
}

// -------------------------------------------------------------------- create

fn create_tx(datum: VaultDatum) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs: [
      Input {
        output_reference: seed,
        output: pay_to(address.from_verification_key(owner), 200_000_000),
      },
    ],
    outputs: [vault_output(funded, datum)],
    mint: nft(),
    fee,
    extra_signatories: [owner],
  }
}

test owner_creates_vault() {
  validate_create(create_tx(rules()), policy, seed)
}

test token_name_is_txid_prefix_and_index() {
  name() == #"1111111111111111111111111111111111111111111111111111111111111103"
}

test attack_create_without_consuming_seed() fail {
  let tx = create_tx(rules())
  validate_create(
    Transaction {
      ..tx,
      inputs: [key_input(0, owner, 200_000_000)],
    },
    policy,
    seed,
  )
}

test attack_create_with_prespent_budget() fail {
  // A vault must start with spent = 0 in no period.
  validate_create(
    create_tx(VaultDatum { ..rules(), period_end: 1, spent: -50_000_000 }),
    policy,
    seed,
  )
}

test attack_create_not_signed_by_owner() fail {
  let tx = create_tx(rules())
  validate_create(Transaction { ..tx, extra_signatories: [agent] }, policy, seed)
}

test attack_create_mints_two() fail {
  let tx = create_tx(rules())
  validate_create(
    Transaction { ..tx, mint: assets.from_asset(policy, name(), 2) },
    policy,
    seed,
  )
}

test attack_create_vault_elsewhere() fail {
  // The NFT goes to the attacker's wallet instead of the script.
  let tx = create_tx(rules())
  validate_create(
    Transaction {
      ..tx,
      outputs: [
        Output {
          ..vault_output(funded, rules()),
          address: address.from_verification_key(attacker),
        },
      ],
    },
    policy,
    seed,
  )
}
