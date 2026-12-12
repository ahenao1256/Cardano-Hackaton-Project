import threading
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

from BACKEND.models import vault_client as module
from BACKEND.models.vault_client import (
    AgentVaultClient,
    OnChainVaultState,
    ValidatorRejectionError,
)
from BACKEND.schemas.vault_schemas import PaymentRequest, VaultRulesState
from BACKEND.settings import settings

TIP_SLOT = 141_411_904
SERVICE = settings.masumi_pay_to_address
ATTACKER = settings.attack_destination_address


def vault(utxo: str, spent: int) -> OnChainVaultState:
    period_ms = 86_400_000
    now_ms = (TIP_SLOT + 1_655_683_200) * 1000
    return OnChainVaultState(
        utxo=utxo,
        lovelace=50_000_000,
        owner="aa" * 28,
        agent="bb" * 28,
        allowed=[SERVICE],
        period_ms=period_ms,
        max_spend=50_000_000,
        max_fee=2_000_000,
        period_end=(now_ms // period_ms + 1) * period_ms,
        spent=spent,
    )


class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0

    def monotonic(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.now += seconds


class PendingPaymentTests(unittest.TestCase):
    def setUp(self) -> None:
        with patch.object(settings, "use_onchain_tx3", False):
            self.client = AgentVaultClient(
                VaultRulesState(
                    period_limit_ada=50,
                    spent_in_period_ada=0,
                    whitelisted_destinations=[SERVICE],
                    is_revoked=False,
                    execution_mode="simulation",
                )
            )
        self.client._real_mode = True
        self.client._tx3 = MagicMock()
        self.client._tx3.script_env.return_value = ({}, settings.vault_policy_id)
        self.client._tx3.vault_address.return_value = settings.vault_script_address
        self.client._submit_tx3_payment = AsyncMock(return_value="cd" * 32)
        self.clock = FakeClock()
        for patcher in (
            patch.object(settings, "agent_mnemonic", "test"),
            patch.object(settings, "cardano_network", "preprod"),
            patch.object(module, "time", self.clock),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def chain(self, *states: tuple[OnChainVaultState, int]) -> None:
        """What each read of the chain returns; the last one repeats."""
        remaining = list(states)
        self.client._fetch_onchain_state = lambda _token: (
            remaining.pop(0) if len(remaining) > 1 else remaining[0]
        )

    def pay(self, destination: str = SERVICE) -> str:
        return self.client.execute_vault_payment(
            PaymentRequest(destination_address=destination, amount_ada=5, reason="t")
        )

    def test_transfer_after_a_payment_waits_and_reaches_the_validator(self) -> None:
        before, after = vault("old#1", 0), vault("new#1", 7_000_000)
        self.chain((before, TIP_SLOT))
        self.pay()
        self.assertEqual(self.clock.now, 0)

        self.chain((before, TIP_SLOT + 5), (before, TIP_SLOT + 10), (after, TIP_SLOT + 15))
        self.client._submit_tx3_payment = AsyncMock(
            side_effect=RuntimeError("tx script returned failure")
        )
        with self.assertRaises(ValidatorRejectionError):
            self.pay(ATTACKER)

        self.assertEqual(self.clock.now, 2 * module.PAYMENT_POLL_SECONDS)
        sent = self.client._submit_tx3_payment.call_args.kwargs
        self.assertEqual(sent["spent_before"], 7_000_000)

    def test_gives_up_when_the_payment_does_not_confirm_in_time(self) -> None:
        self.chain((vault("old#1", 0), TIP_SLOT))
        self.pay()
        with self.assertRaisesRegex(RuntimeError, "waiting for the vault UTxO"):
            self.pay()
        self.assertLessEqual(self.clock.now, module.PAYMENT_WAIT_SECONDS)
        self.assertEqual(self.client._submit_tx3_payment.call_count, 1)

    def test_an_expired_payment_does_not_block_the_vault(self) -> None:
        self.chain((vault("old#1", 0), TIP_SLOT))
        self.pay()
        self.chain((vault("old#1", 0), TIP_SLOT + 301))
        self.assertEqual(self.client.get_state().spent_in_period_ada, 0)
        self.pay()
        self.assertEqual(self.client._submit_tx3_payment.call_count, 2)
        self.assertEqual(self.clock.now, 0)

    def test_reports_a_busy_vault_instead_of_queueing_forever(self) -> None:
        self.chain((vault("old#1", 0), TIP_SLOT))
        errors: list[Exception] = []

        def second_caller() -> None:
            try:
                self.pay()
            except Exception as exc:
                errors.append(exc)

        with patch.object(module, "PAYMENT_WAIT_SECONDS", 0.05):
            with self.client._onchain_payment_lock:
                thread = threading.Thread(target=second_caller)
                thread.start()
                thread.join(timeout=5)
        self.assertIn("Another payment is in progress", str(errors[0]))


if __name__ == "__main__":
    unittest.main()
