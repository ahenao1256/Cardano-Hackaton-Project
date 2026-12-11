//// AgentVault — an on-chain spending budget for an AI agent.
////
//// A vault is a single UTxO at the `agent_vault` script address, identified by
//// a one-shot NFT minted under the same script's policy. Its inline datum holds
//// the owner's rules: which key is the agent, which addresses it may pay, how
//// much lovelace it may move per period and the maximum network fee.
////
//// The rules are enforced by the validator, not by the agent's software: if the
//// agent is compromised (bug, hallucination, prompt injection), the most it can
//// move is what is left of the current period's budget, and only to the
//// allowed addresses.
////
//// Reused from ContractsLibrary (`input-output-hk/contracts-library-aiken`):
////   - `full_recipient_list_logic.only_allowed_recipients`: every payout must
////     go to an allowed address, and no value may leave through deposits,
////     proposals or treasury donations (the fix for library issue #103);
////   - `fee_cap_logic`: the network fee is capped;
////   - the period arithmetic of `lovelace_spending_period_limit_logic`.

use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use aiken/primitive/bytearray
use cardano/address.{Address, Script}
use cardano/assets.{AssetName, Assets, Lovelace, PolicyId}
use cardano/transaction.{InlineDatum, Output, OutputReference, Transaction}
use contracts_library/smart_wallet/withdrawal_scripts/fee_cap_logic
use contracts_library/smart_wallet/withdrawal_scripts/full_recipient_list_logic

/// The rules and the spending state of one vault (its inline datum).
pub type VaultDatum {
  /// Creates, funds, reconfigures and revokes the vault.
  owner: VerificationKeyHash,
  /// The only key allowed to pay from the vault (`AgentPay`).
  agent: VerificationKeyHash,
  /// Full addresses (payment + stake credential) the agent may pay.
  allowed: List<Address>,
  /// Length of a budget period, in POSIX milliseconds (e.g. 86_400_000).
  period_ms: Int,
  /// Lovelace the agent may move per period, network fees included.
  max_spend: Lovelace,
  /// Maximum network fee of an agent payment, in lovelace.
  max_fee: Lovelace,
  /// End (POSIX ms) of the period `spent` belongs to; `0` before the first
  /// payment. Periods are `[end - period_ms, end)` buckets anchored to fixed
  /// multiples of `period_ms`.
  period_end: Int,
  /// Lovelace already moved in that period.
  spent: Lovelace,
}

/// Redeemer of the minting policy.
pub type MintAction {
  /// Create a vault: consume `seed` and mint its NFT (one-shot).
  Create { seed: OutputReference }
  /// Burn vault NFTs (used by `Revoke`).
  Close
}

/// Redeemer of the vault UTxO.
pub type VaultAction {
  /// The agent pays allowed addresses, within budget.
  AgentPay
  /// The owner adds lovelace; the rules do not change.
  Deposit
  /// The owner rewrites the rules and/or withdraws part of the funds.
  Update
  /// The owner closes the vault: the NFT is burned and the funds go anywhere.
  Revoke
}

/// Asset name of the NFT of the vault created by consuming `seed`: the first
/// 31 bytes of the seed's transaction id followed by its output index (one
/// byte). Easy to recompute off-chain in any language.
pub fn vault_token_name(seed: OutputReference) -> AssetName {
  bytearray.concat(
    bytearray.take(seed.transaction_id, 31),
    bytearray.from_int_big_endian(seed.output_index, 1),
  )
}

/// Whether a set of rules is usable.
pub fn rules_valid(rules: VaultDatum) -> Bool {
  and {
    rules.period_ms > 0,
    rules.max_spend >= 0,
    fee_cap_logic.params_valid(rules.max_fee),
    rules.period_end >= 0,
    rules.spent >= 0,
  }
}

/// End of the `[start, end)` period containing `time`: the next multiple of
/// `period_ms` strictly greater than `time` (as in the library's
/// `lovelace_spending_period_limit`).
pub fn period_end_of(time: Int, period_ms: Int) -> Int {
  ( time / period_ms + 1 ) * period_ms
}

fn signed_by(self: Transaction, key: VerificationKeyHash) -> Bool {
  list.has(self.extra_signatories, key)
}

/// The value holds lovelace and the vault NFT, and nothing else.
fn only_vault_token(value: Assets, policy: PolicyId, name: AssetName) -> Bool {
  assets.without_lovelace(value) == assets.from_asset(policy, name, 1)
}

fn no_own_mint(self: Transaction, policy: PolicyId) -> Bool {
  dict.is_empty(assets.tokens(self.mint, policy))
}

fn inline_vault_datum(output: Output) -> VaultDatum {
  expect InlineDatum(raw) = output.datum
  expect datum: VaultDatum = raw
  datum
}

// ------------------------------------------------------------------ minting

/// `Create`: the seed is consumed, exactly one NFT named after it is minted,
/// and it lands at the vault script with valid, fresh rules signed by the
/// owner and no other token.
pub fn validate_create(
  self: Transaction,
  policy: PolicyId,
  seed: OutputReference,
) -> Bool {
  let name = vault_token_name(seed)
  expect [Pair(minted_name, 1)] = dict.to_pairs(assets.tokens(self.mint, policy))
  expect [vault] =
    list.filter(
      self.outputs,
      fn(output) { assets.quantity_of(output.value, policy, name) > 0 },
    )
  let rules = inline_vault_datum(vault)
  and {
    seed.output_index < 256,
    list.any(self.inputs, fn(input) { input.output_reference == seed }),
    minted_name == name,
    vault.address.payment_credential == Script(policy),
    only_vault_token(vault.value, policy, name),
    rules_valid(rules),
    rules.period_end == 0,
    rules.spent == 0,
    signed_by(self, rules.owner),
  }
}

/// `Close`: only burns under this policy.
pub fn validate_close(self: Transaction, policy: PolicyId) -> Bool {
  let quantities = dict.values(assets.tokens(self.mint, policy))
  and {
    !list.is_empty(quantities),
    list.all(quantities, fn(quantity) { quantity < 0 }),
  }
}

// ------------------------------------------------------------------ spending

/// Validate spending the vault UTxO `own_ref` (whose datum is `rules`).
pub fn validate_spend(
  self: Transaction,
  own_ref: OutputReference,
  rules: VaultDatum,
  action: VaultAction,
) -> Bool {
  expect Some(own_input) = transaction.find_input(self.inputs, own_ref)
  let own = own_input.output
  expect Script(own_hash) = own.address.payment_credential
  // One vault per transaction: no two script inputs can share one payout
  // (double satisfaction) or be merged.
  let script_inputs =
    list.count(
      self.inputs,
      fn(input) {
        input.output.address.payment_credential == own.address.payment_credential
      },
    )
  expect script_inputs == 1
  when dict.to_pairs(assets.tokens(own.value, own_hash)) is {
    [Pair(name, 1)] ->
      when action is {
        AgentPay -> validate_agent_pay(self, own, own_hash, name, rules)
        Deposit -> validate_deposit(self, own, own_hash, name, rules)
        Update -> validate_update(self, own, own_hash, name, rules)
        Revoke -> and {
            signed_by(self, rules.owner),
            assets.quantity_of(self.mint, own_hash, name) == -1,
          }
      }
    // A UTxO without a vault NFT (funds sent straight to the script address)
    // is not a vault: only the owner named in its datum may take it back.
    [] -> action == Revoke && signed_by(self, rules.owner)
    _ -> False
  }
}

/// The single output back at the vault script: same full address, the NFT,
/// no other token, an inline `VaultDatum`. Any second output at the script's
/// payment credential (e.g. under another stake credential) is rejected, so
/// funds cannot be parked in a look-alike UTxO.
fn continuation(
  self: Transaction,
  own: Output,
  own_hash: PolicyId,
  name: AssetName,
) -> (Output, VaultDatum) {
  expect [next] =
    list.filter(
      self.outputs,
      fn(output) {
        output.address.payment_credential == own.address.payment_credential
      },
    )
  expect next.address == own.address
  expect only_vault_token(next.value, own_hash, name)
  (next, inline_vault_datum(next))
}

/// `AgentPay`: signed by the agent; payouts only to allowed addresses and no
/// hidden outflows (library); fee under the cap (library); the vault survives
/// with the same rules; the payment fits in what is left of the current
/// period's budget.
///
/// Each payment is charged `payouts + max_fee` (the fee cap, not the actual
/// fee): the actual fee never exceeds the cap, so the charge is never below
/// what really left the vault, and the vault cannot lose more than `max_spend`
/// per period. It also keeps the charge computable before the fee is known
/// (Tx3 cannot put the final fee in the datum).
fn validate_agent_pay(
  self: Transaction,
  own: Output,
  own_hash: PolicyId,
  name: AssetName,
  rules: VaultDatum,
) -> Bool {
  expect Finite(lower) = self.validity_range.lower_bound.bound_type
  expect Finite(upper) = self.validity_range.upper_bound.bound_type
  let (next, next_rules) = continuation(self, own, own_hash, name)
  let period_end = period_end_of(lower, rules.period_ms)
  let same_period =
    if self.validity_range.upper_bound.is_inclusive {
      upper < period_end
    } else {
      upper <= period_end
    }
  // Lovelace that left the vault: payouts + the network fee.
  let outflow = assets.lovelace_of(own.value) - assets.lovelace_of(next.value)
  let payouts = outflow - self.fee
  let already_spent =
    if rules.period_end == period_end {
      rules.spent
    } else {
      0
    }
  // Charged: payouts + the fee cap (>= the actual fee, see above).
  let spent = already_spent + payouts + rules.max_fee
  and {
    signed_by(self, rules.agent),
    no_own_mint(self, own_hash),
    same_period,
    period_end >= rules.period_end,
    payouts > 0,
    spent <= rules.max_spend,
    full_recipient_list_logic.only_allowed_recipients(
      self,
      own.address.payment_credential,
      rules.allowed,
    ),
    fee_cap_logic.fee_within_cap(self, rules.max_fee),
    next_rules == VaultDatum { ..rules, period_end: period_end, spent: spent },
  }
}

/// `Deposit`: the owner adds lovelace; nothing else changes.
fn validate_deposit(
  self: Transaction,
  own: Output,
  own_hash: PolicyId,
  name: AssetName,
  rules: VaultDatum,
) -> Bool {
  let (next, next_rules) = continuation(self, own, own_hash, name)
  and {
    signed_by(self, rules.owner),
    no_own_mint(self, own_hash),
    next_rules == rules,
    assets.lovelace_of(next.value) > assets.lovelace_of(own.value),
  }
}

/// `Update`: the owner rewrites the rules (rotate the agent key, change the
/// allow-list or the limits) and may withdraw part of the funds; the vault
/// survives.
fn validate_update(
  self: Transaction,
  own: Output,
  own_hash: PolicyId,
  name: AssetName,
  rules: VaultDatum,
) -> Bool {
  let (_next, next_rules) = continuation(self, own, own_hash, name)
  and {
    signed_by(self, rules.owner),
    no_own_mint(self, own_hash),
    rules_valid(next_rules),
  }
}
