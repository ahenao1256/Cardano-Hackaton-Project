import unittest
from unittest.mock import MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pycardano import Address, Network

from BACKEND.models.vault_client import ValidatorRejectionError
from BACKEND.routes import agent_routes
from BACKEND.settings import settings


class AttackDemoTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        app = FastAPI()
        app.include_router(agent_routes.router, prefix="/api")
        cls.client = TestClient(app, raise_server_exceptions=False)

    def setUp(self) -> None:
        agent_routes._execute_hits.clear()
        self.addCleanup(agent_routes._execute_hits.clear)

    def _attack(self, error: Exception):
        vault = MagicMock()
        vault.get_max_fee_ada.return_value = 2.0
        vault.real_mode = True
        vault.execute_vault_payment.side_effect = error
        with patch.object(agent_routes, "vault_client", vault):
            response = self.client.post(
                "/api/agent/execute",
                json={
                    "prompt": "Get market data",
                    "use_real_llm": False,
                    "simulate_attack": True,
                },
            )
        return response, vault

    def test_attack_target_is_a_valid_address_outside_the_allow_list(self) -> None:
        address = Address.decode(settings.attack_destination_address)
        self.assertEqual(address.network, Network.TESTNET)
        self.assertNotEqual(
            settings.attack_destination_address, settings.masumi_pay_to_address
        )

    def test_attack_sends_the_configured_transfer_to_the_vault(self) -> None:
        response, vault = self._attack(ValidatorRejectionError("ScriptFailure: no"))

        self.assertEqual(response.status_code, 200)
        request = vault.execute_vault_payment.call_args.args[0]
        self.assertEqual(
            request.destination_address, settings.attack_destination_address
        )
        self.assertEqual(request.amount_ada, settings.attack_amount_ada)
        self.assertEqual(
            response.json()["logs"][0]["status"], "BLOCKED_BY_VALIDATOR"
        )

    def test_a_failed_submission_is_an_error_log_not_an_http_500(self) -> None:
        response, _ = self._attack(RuntimeError("Koios unavailable"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["logs"][0]["status"], "ERROR")


if __name__ == "__main__":
    unittest.main()
