from threading import RLock
from uuid import uuid4

from BACKEND.schemas.vault_schemas import PaymentRequest, VaultRulesState


class ValidatorRejectionError(Exception):
    """Raised when a payment violates the local vault validator rules."""


class AgentVaultClient:
    def __init__(self, initial_state: VaultRulesState):
        self._state = initial_state.model_copy(deep=True)
        self._lock = RLock()

    def get_state(self) -> VaultRulesState:
        with self._lock:
            return self._state.model_copy(deep=True)

    def reset_period_spending(self) -> VaultRulesState:
        with self._lock:
            self._state.spent_in_period_ada = 0.0
            return self._state.model_copy(deep=True)

    def execute_vault_payment(self, request: PaymentRequest) -> str:
        """Validate and simulate a payment; no transaction is submitted on-chain."""
        with self._lock:
            if self._state.is_revoked:
                raise ValidatorRejectionError("ScriptFailure: Vault has been revoked")

            if request.destination_address not in self._state.whitelisted_destinations:
                raise ValidatorRejectionError(
                    "ScriptFailure: Destination not in whitelist"
                )

            total_spent = self._state.spent_in_period_ada + request.amount_ada
            if total_spent > self._state.period_limit_ada:
                raise ValidatorRejectionError(
                    "ScriptFailure: Period spending limit exceeded"
                )

            self._state.spent_in_period_ada = total_spent

        return uuid4().hex + uuid4().hex
