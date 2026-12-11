import unittest
from threading import RLock
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import cbor2
from BACKEND.models.ai_agent import AgentVaultBrain
from BACKEND.models.vault_client import AgentVaultClient, OnChainVaultState
from BACKEND.schemas.vault_schemas import (
    AgentTaskRequest,
    AgentWalletInfo,
    VaultRulesState,
)
from BACKEND.settings import settings


class DynamicVaultTests(unittest.TestCase):
    def test_agent_task_accepts_optional_vault_token_name(self) -> None:
        token_name = "ab" * 32

        task = AgentTaskRequest(prompt="Research", token_name=token_name)

        self.assertEqual(task.token_name, token_name)

    def test_agent_tool_passes_selected_token_to_vault_client(self) -> None:
        token_name = "ab" * 32

        class FakeVaultClient:
            received_token_name: str | None = None

            def execute_vault_payment(self, request, *, token_name=None):
                self.received_token_name = token_name
                return "submitted-tx"

            def get_max_fee_ada(self, selected_token=None):
                return 2.0

        vault_client = FakeVaultClient()
        brain = AgentVaultBrain(
            vault_client=vault_client,
            log_callback=lambda **kwargs: SimpleNamespace(id="log-id"),
            token_name=token_name,
        )

        result = brain.transfer_ada_from_vault(
            destination_address="addr_test1_example",
            amount_ada=1.0,
            reason="test",
        )

        self.assertEqual(vault_client.received_token_name, token_name)
        self.assertEqual(result["status"], "SUCCESS")

    def test_state_uses_selected_token_and_reports_runtime_mode(self) -> None:
        selected_token = "ab" * 32
        state = OnChainVaultState(
            utxo="tx#0",
            lovelace=100_000_000,
            owner="owner",
            agent="agent",
            allowed=[],
            period_ms=86_400_000,
            max_spend=50_000_000,
            max_fee=2_000_000,
            period_end=0,
            spent=0,
        )
        client = AgentVaultClient.__new__(AgentVaultClient)
        client._real_mode = True
        client._lock = RLock()
        client._pending_payments = {}
        client._max_fee_by_token_name = {}

        with (
            patch.object(settings, "cardano_network", "preprod"),
            patch.object(
                client,
                "_fetch_onchain_state",
                return_value=(state, 100),
            ) as fetch_state,
            patch.object(client, "_current_period_spent", return_value=0),
            patch.object(client, "_current_period_end", return_value=200_000_000),
        ):
            result = client.get_state(token_name=selected_token)

        fetch_state.assert_called_once_with(selected_token)
        self.assertEqual(result.execution_mode, "onchain")

    def test_simulation_state_overrides_stale_execution_mode(self) -> None:
        client = AgentVaultClient.__new__(AgentVaultClient)
        client._real_mode = False
        client._lock = RLock()
        client._state = VaultRulesState(
            period_limit_ada=50.0,
            spent_in_period_ada=0.0,
            whitelisted_destinations=[],
            is_revoked=False,
            execution_mode="onchain",
        )

        result = client.get_state(token_name="ab" * 32)

        self.assertEqual(result.execution_mode, "simulation")

    def test_lists_only_vaults_for_the_configured_agent(self) -> None:
        agent_hash = bytes.fromhex("11" * 28)
        other_hash = bytes.fromhex("22" * 28)
        token_name = "ab" * 32
        policy_id = "cd" * 28

        def vault_utxo(name: str, agent: bytes, index: int) -> dict:
            datum = cbor2.dumps(
                cbor2.CBORTag(
                    121,
                    [b"\x33" * 28, agent, [], 86_400_000, 50_000_000, 2_000_000, 0, 7_000_000],
                )
            )
            return {
                "tx_hash": f"tx-{index}",
                "tx_index": index,
                "value": "100000000",
                "inline_datum": {"bytes": datum.hex()},
                "asset_list": [
                    {
                        "policy_id": policy_id,
                        "asset_name": name,
                        "quantity": "1",
                    }
                ],
            }

        client = AgentVaultClient.__new__(AgentVaultClient)
        client._real_mode = True
        fixtures = [
            vault_utxo(token_name, agent_hash, 0),
            vault_utxo("ef" * 32, other_hash, 1),
        ]
        with (
            patch.object(settings, "cardano_network", "preprod"),
            patch.object(settings, "vault_policy_id", policy_id),
            patch.object(
                settings,
                "koios_url",
                "https://koios.example/api/v1",
            ),
            patch.object(
                settings,
                "vault_script_address",
                "addr_test1_script",
            ),
            patch(
                "BACKEND.models.vault_client.httpx.Client"
            ) as http_client_factory,
            patch(
                "BACKEND.models.vault_client.AgentVaultClient._fetch_vault_utxos",
                return_value=fixtures,
            ),
            patch(
                "BACKEND.models.vault_client.AgentVaultClient._fetch_tip_slot",
                return_value=100,
            ),
            patch(
                "BACKEND.models.cardano_wallet.agent_wallet_info",
                AgentWalletInfo(
                    address="addr_test1_agent",
                    pub_key_hash=agent_hash.hex(),
                    network="preprod",
                ),
            ),
        ):
            http_client_factory.return_value.__enter__.return_value = MagicMock()
            vaults = client.list_agent_vaults()

        self.assertEqual(len(vaults), 1)
        self.assertEqual(vaults[0].token_name, token_name)
        self.assertEqual(vaults[0].execution_mode, "onchain")
        self.assertEqual(vaults[0].spent_in_period_ada, 0.0)


if __name__ == "__main__":
    unittest.main()
