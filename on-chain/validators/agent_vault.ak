//// AgentVault validator: the vault UTxO (spend) and its one-shot NFT (mint)
//// share one script, so the vault address and the NFT policy id are the same
//// hash. The rules live in `lib/agent_vault/rules.ak`; see `spec/agentvault.md`.

use agent_vault/rules.{
  Close, Create, MintAction, VaultAction, VaultDatum, validate_close,
  validate_create, validate_spend,
}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}

validator agent_vault {
  mint(redeemer: MintAction, policy_id: PolicyId, self: Transaction) {
    when redeemer is {
      Create { seed } -> validate_create(self, policy_id, seed)
      Close -> validate_close(self, policy_id)
    }
  }

  spend(
    datum: Option<VaultDatum>,
    redeemer: VaultAction,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(rules) = datum
    validate_spend(self, own_ref, rules, redeemer)
  }

  else(_) {
    fail
  }
}
