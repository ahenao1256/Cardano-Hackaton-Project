# AgentVault — protocol specification

AgentVault gives an AI agent a spending **budget** instead of a wallet. The
owner locks funds in a vault UTxO whose rules are enforced by the
`agent_vault` validator: the agent may pay only allowed addresses, only up to a
limit per period, and the owner can revoke at any time. If the agent is
compromised (bug, hallucination, prompt injection), the most it can move is
what is left of the current period's budget, and only to allowed addresses.

- Validator: [`on-chain/validators/agent_vault.ak`](../on-chain/validators/agent_vault.ak)
  (rules in [`on-chain/lib/agent_vault/rules.ak`](../on-chain/lib/agent_vault/rules.ak)).
- Transactions: [`off-chain/agent_vault.tx3`](../off-chain/agent_vault.tx3).
- Tests: [`on-chain/lib/agent_vault/rules.test.ak`](../on-chain/lib/agent_vault/rules.test.ak)
  (unit, attack and property tests) and
  [`off-chain/src/agent_vault.devnet.test.ts`](../off-chain/src/agent_vault.devnet.test.ts)
  (end-to-end on a Dolos devnet).

## 1. Actors

| Actor   | Role                                                                    |
| ------- | ----------------------------------------------------------------------- |
| Owner   | Creates, funds, reconfigures and revokes the vault (key `owner`).       |
| Agent   | Signs payments from the vault (key `agent`). Only provides collateral.  |
| Service | An allowed payee (e.g. a Masumi / x402 provider).                       |
| Anyone  | May send ADA to the script address; that does not create a vault.      |

## 2. Assets

- **Lovelace** — the budget. Limits and fees are counted in lovelace.
- **Vault NFT** — one per vault, minted under the `agent_vault` policy (the same
  hash as the script address). Asset name = first 31 bytes of the seed UTxO's
  transaction id followed by the seed's output index (one byte). It tells a
  real vault apart from anything else sitting at the address, and it is burned
  on revoke.

## 3. Validator `agent_vault` (not parameterized)

One script with a `mint` and a `spend` handler: every vault lives at the same
address, and its NFT policy id is that address's script hash.

### Datum `VaultDatum`

| Field        | Type            | Meaning                                                   |
| ------------ | --------------- | --------------------------------------------------------- |
| `owner`      | key hash        | Owner's payment key.                                      |
| `agent`      | key hash        | The only key that can pay.                                |
| `allowed`    | `List<Address>` | Full addresses (payment + stake credential) the agent may pay. |
| `period_ms`  | Int             | Budget period length (e.g. 86 400 000 = one day).         |
| `max_spend`  | Lovelace        | Budget per period, fee allowance included.                |
| `max_fee`    | Lovelace        | Cap on the network fee of an agent payment (> 0).         |
| `period_end` | Int (POSIX ms)  | End of the period `spent` belongs to; 0 before the first payment. |
| `spent`      | Lovelace        | Charged so far in that period.                            |

Periods are `[end - period_ms, end)` buckets anchored to multiples of
`period_ms` (same arithmetic as ContractsLibrary's
`lovelace_spending_period_limit`), so the window never slides.

### Mint redeemer `MintAction`

- `Create { seed }` — the seed is consumed; exactly one token, named after the
  seed, is minted; it goes to exactly one output at the script's payment
  credential holding only lovelace + the NFT, with an inline `VaultDatum` that
  has valid rules (`period_ms > 0`, `max_spend >= 0`, `max_fee > 0`),
  `period_end = 0`, `spent = 0`, and is signed by its `owner`.
- `Close` — only burns under the policy.

### Spend redeemer `VaultAction`

Common to every action: exactly **one** input from the script in the
transaction (no merging, no double satisfaction).

If the spent UTxO holds no vault NFT (ADA sent straight to the address), the
only allowed action is `Revoke` signed by the datum's `owner`.

For a vault UTxO, "continuation" means: exactly one output at the script's
payment credential, at the **same full address**, holding only lovelace + the
same NFT, with an inline `VaultDatum`.

- **`AgentPay`**
  1. Signed by `agent`.
  2. Nothing minted or burned under the policy.
  3. Both validity bounds are finite and lie in the same period; the period
     is not earlier than the stored one.
  4. `payouts = (vault lovelace in − out) − fee > 0`.
  5. Charged = `payouts + max_fee`; `spent' = (spent if same period else 0) + charged`
     and `spent' <= max_spend`.
  6. Every output outside the script goes to an address in `allowed`, and no
     value leaves through deposits, proposals or treasury donations —
     ContractsLibrary `full_recipient_list_logic.only_allowed_recipients`.
  7. `fee <= max_fee` — ContractsLibrary `fee_cap_logic`.
  8. The continuation datum equals the input datum except `period_end` and
     `spent`, which take the new values.
- **`Deposit`** — signed by `owner`; nothing minted; continuation datum
  unchanged; continuation lovelace strictly greater.
- **`Update`** — signed by `owner`; nothing minted; continuation datum has
  valid rules (rotate the agent key, change allow-list or limits, withdraw part
  of the funds).
- **`Revoke`** — signed by `owner`; the vault NFT is burned (−1). Funds go
  anywhere.

### Why the fee cap is charged, not the actual fee

The fee is only known once the transaction is built, and Tx3 cannot write it
into the datum. Charging `max_fee` instead keeps the charge computable up
front and is never lower than what really left the vault (the fee is capped
by rule 7), so the vault never loses more than `max_spend` per period.

Choosing `max_fee`: it must cover the real fee of an `agent_pay`, or every
payment is rejected. On preprod, Demeter's hosted TRP prices script
transactions at size + a flat 1.5 ADA, so a payment costs about 1.83 ADA
there; the CLI therefore defaults to `max_fee = 2 ADA`. A lower cap is fine
with a TRP that measures the script's execution units (the local devnet).

## 4. Transactions (`off-chain/agent_vault.tx3`)

| Tx             | Signer | Inputs                     | Outputs                                  | Mint       |
| -------------- | ------ | -------------------------- | ---------------------------------------- | ---------- |
| `create_vault` | Owner  | seed (owner)               | vault (NFT + deposit, rules), owner change | +1 NFT (`Create`) |
| `deposit`      | Owner  | vault, owner funds         | vault (+amount), owner change            | —          |
| `agent_pay`    | Agent  | vault                      | payee, vault (− payout − fee)            | —          |
| `update_rules` | Owner  | vault, owner gas           | vault (same value, new rules), owner change | —       |
| `revoke`       | Owner  | vault                      | owner (everything)                       | −1 NFT (`Close`) |

Every transaction takes its collateral from its signer: one UTxO of at least
5 ADA (the ledger requires collateral >= 150% of the fee, and 5 ADA covers fees
up to ~3.3 ADA). On preprod the TRP picked a collateral UTxO apart from the
inputs it spends, so the owner and the agent each need such a UTxO besides the
funds they move. There is no collateral return: the 5 ADA would only be lost by
a transaction submitted as phase-2 invalid, and nodes reject a failing script
before that (that is how the attacks above are refused).

`deposit` and `update_rules` ask the owner for 2 ADA more than they spend
(`deposit + fees + 2 ADA`, `fees + 2 ADA`), so the owner's change output never
falls below the ledger's minimum UTxO: with just `fees`, the TRP picked a
2.17 ADA UTxO on preprod and the 0.34 ADA change was rejected.

`agent_pay` takes `period_end` and `spent_before` from the caller (computed
from the datum and the tip's ledger time); the validator recomputes and checks
both, so a wrong value only makes the transaction fail.

## 5. Invariants

1. **Budget.** Per period, lovelace leaving a vault through `AgentPay` is at
   most `max_spend`.
2. **Destinations.** Through `AgentPay`, vault value reaches only addresses in
   `allowed`, the fee (capped) or the vault itself.
3. **Authority.** Only `agent` can trigger `AgentPay`; only `owner` can
   deposit, update or revoke. The agent cannot change any rule.
4. **Revocation.** The owner can always close the vault alone and recover all
   funds, whatever the agent does.
5. **Identity.** A vault is the UTxO holding its NFT; the NFT exists only at
   the script (one per vault) until it is burned.

## 6. Tests

Aiken (`aiken check`, 45 tests): happy paths for every action, one property
test (any amount passes iff `amount + max_fee <= max_spend`) and attack tests
that start from a valid payment and change one thing:

- payee outside the allow-list; allowed key with the attacker's stake key;
- "change" output to the agent; second output parked at the script;
- treasury donation; stake registration deposit (ContractsLibrary issue #103);
- fee above the cap; charging the actual fee instead of the cap;
- over budget in one payment; over budget across payments; under-reported
  `spent`; validity window across two periods; open-ended validity;
- not signed by the agent / no signature; agent rewrites the allow-list or the
  limit; agent drops the NFT; two vaults in one transaction; minting under the
  vault policy;
- deposit that takes money out / changes rules / is not signed by the owner;
  update by the agent / to broken rules / adding a junk token;
- revoke by the agent / without burning; close minting instead of burning;
- create without consuming the seed / with pre-spent budget / not signed by
  the owner / minting two / sending the NFT elsewhere.

Devnet (`just test`): create, pay within budget, accumulate, deposit, rotate
the agent key, revoke; and rejected on-chain: payee outside the allow-list,
one payment over budget, second payment over budget, lying about `spent`,
wrong signer, agent trying to revoke. The CLI is exercised end to end too.
Unit (`chain.test.ts`): the Koios and Blockfrost query providers map to the
same UTxO shape, page, and send their keys.

Preprod (by hand, Demeter TRP + Koios): create, pay within budget, revoke;
rejected on-chain: payee outside the allow-list and one payment over budget.
The same pay/reject cases pass from Python (`off-chain/python/agent_pay.py`,
Tx3 Python SDK) with an agent signing from a CIP-1852 mnemonic.

## 7. Open points

- Budget is in lovelace only; a stablecoin budget (USDM) would need the same
  rules over a native token.
- Multi-agent vaults (several keys, one budget each) are out of scope.
- ContractsLibrary is pre-1.0 and unaudited; the version is pinned (v0.2.0).
