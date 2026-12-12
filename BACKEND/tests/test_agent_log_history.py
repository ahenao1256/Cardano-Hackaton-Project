import unittest
from datetime import datetime, timezone
from threading import RLock
from unittest.mock import MagicMock, patch

import cbor2
import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pycardano import Address, Network, VerificationKeyHash

from BACKEND.models.vault_client import AgentVaultClient
from BACKEND.routes import agent_routes
from BACKEND.schemas.vault_schemas import AgentExecutionLog
from BACKEND.settings import settings


class AgentLogHistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        app = FastAPI()
        app.include_router(agent_routes.router, prefix="/api")
        cls.client = TestClient(app)

    def test_logs_rebuild_from_koios_and_merge_session_tx_hashes(self) -> None:
        token_name = "ab" * 32
        policy_id = "aa" * 28
        tx_hashes = ["11" * 32, "22" * 32]
        owner_hash = b"\x33" * 28
        allowed_address = Address(
            payment_part=VerificationKeyHash(b"\x44" * 28),
            network=Network.TESTNET,
        )
        owner_address = str(
            Address(
                payment_part=VerificationKeyHash(owner_hash),
                network=Network.TESTNET,
            )
        )
        allowed_credential = cbor2.CBORTag(
            121,
            [bytes(allowed_address.payment_part)],
        )
        allowed_datum = cbor2.CBORTag(
            121,
            [
                allowed_credential,
                cbor2.CBORTag(122, []),
            ],
        )
        vault_datum = cbor2.dumps(
            cbor2.CBORTag(
                121,
                [
                    owner_hash,
                    b"\x55" * 28,
                    [allowed_datum],
                    86_400_000,
                    50_000_000,
                    2_000_000,
                    0,
                    0,
                ],
            )
        ).hex()

        def transaction_outputs(amount: int) -> list[dict]:
            return [
                {
                    "payment_addr": {"bech32": str(allowed_address)},
                    "tx_index": 0,
                    "value": str(amount),
                    "asset_list": [],
                },
                {
                    "address": settings.vault_script_address,
                    "tx_index": 1,
                    "value": "90000000",
                    "asset_list": [
                        {
                            "policy_id": policy_id,
                            "asset_name": token_name,
                            "quantity": "1",
                        }
                    ],
                    "inline_datum": {"bytes": vault_datum},
                },
                {
                    "address": owner_address,
                    "tx_index": 2,
                    "value": "1000000",
                    "asset_list": [],
                },
            ]

        tx_timestamps = [1_730_000_000, 1_730_000_100]
        tx_info = [
            {
                "tx_hash": tx_hashes[0],
                "tx_timestamp": tx_timestamps[0],
                "metadata": {},
                "tx_outputs": transaction_outputs(5_000_000),
            },
            {
                "tx_hash": tx_hashes[1],
                "tx_timestamp": tx_timestamps[1],
                "metadata": {},
                "outputs": transaction_outputs(3_000_000),
            },
        ]
        asset_txs_response = MagicMock()
        asset_txs_response.json.return_value = [
            {"tx_hash": tx_hash} for tx_hash in tx_hashes
        ]
        tx_info_response = MagicMock()
        tx_info_response.json.return_value = tx_info
        koios_client = MagicMock()
        koios_client.post.side_effect = [
            asset_txs_response,
            tx_info_response,
        ]
        koios_context = MagicMock()
        koios_context.__enter__.return_value = koios_client
        koios_context.__exit__.return_value = None

        vault_client = AgentVaultClient.__new__(AgentVaultClient)
        vault_client._real_mode = True
        vault_client._history_lock = RLock()
        vault_client._history_cache = {}
        session_logs: list[AgentExecutionLog] = []
        local_duplicate = AgentExecutionLog(
            id="session-log",
            step="Pay Masumi x402 request",
            status="SUCCESS",
            amount_ada=5.0,
            destination=str(allowed_address),
            tx_hash=tx_hashes[0],
            validator_message="Submitted in this session",
            timestamp=datetime.now(timezone.utc).isoformat(),
        )

        with (
            patch.object(agent_routes, "vault_client", vault_client),
            patch.object(agent_routes, "_execution_logs", session_logs),
            patch.object(settings, "cardano_network", "preprod"),
            patch.object(settings, "koios_url", "https://koios.example/api/v1"),
            patch.object(settings, "vault_policy_id", policy_id),
            patch.object(
                settings,
                "vault_script_address",
                "addr_test1wqwhhmxr3tuazpchf2sdef8h88hjurh72d3zzdzh0d82tegpcnxcj",
            ),
            patch(
                "BACKEND.models.vault_client.httpx.Client",
                return_value=koios_context,
            ),
        ):
            first_response = self.client.get(
                f"/api/agent/logs?token_name={token_name}"
            )
            session_logs.append(local_duplicate)
            second_response = self.client.get(
                f"/api/agent/logs?token_name={token_name}"
            )

        self.assertEqual(first_response.status_code, 200)
        first_logs = first_response.json()
        self.assertEqual(len(first_logs), 2)
        first_payment = next(
            entry for entry in first_logs if entry["tx_hash"] == tx_hashes[0]
        )
        self.assertEqual(first_payment["id"], tx_hashes[0])
        self.assertEqual(first_payment["step"], "Pay Masumi x402 request")
        self.assertEqual(first_payment["status"], "SUCCESS")
        self.assertEqual(first_payment["amount_ada"], 5.0)
        self.assertEqual(first_payment["destination"], str(allowed_address))
        self.assertEqual(
            first_payment["validator_message"],
            "Verified on Cardano Preprod",
        )
        self.assertEqual(
            first_payment["timestamp"],
            datetime.fromtimestamp(
                tx_timestamps[0],
                tz=timezone.utc,
            ).isoformat(),
        )
        self.assertEqual(len(first_payment["tx_hash"]), 64)

        self.assertEqual(second_response.status_code, 200)
        second_logs = second_response.json()
        duplicate_entries = [
            entry for entry in second_logs if entry["tx_hash"] == tx_hashes[0]
        ]
        self.assertEqual(len(duplicate_entries), 1)
        self.assertEqual(duplicate_entries[0]["id"], tx_hashes[0])
        self.assertIn(tx_hashes[1], [entry["tx_hash"] for entry in second_logs])
        self.assertEqual(koios_client.post.call_count, 2)
        self.assertEqual(
            koios_client.post.call_args_list[0].kwargs["json"],
            {
                "_asset_policy": "aa" * 28,
                "_asset_name": token_name,
                "_history": True,
            },
        )
        self.assertEqual(
            koios_client.post.call_args_list[1].kwargs["json"],
            {
                "_tx_hashes": tx_hashes,
                "_assets": True,
                "_scripts": True,
                "_bytecode": True,
            },
        )

    def test_unconfirmed_payment_shows_its_amount_not_the_download_step(self) -> None:
        tx_hash = "ab" * 32

        def entry(step: str, amount: float, tx: str | None, minute: int):
            return AgentExecutionLog(
                id=step,
                step=step,
                status="SUCCESS" if tx else "BLOCKED_BY_VALIDATOR",
                amount_ada=amount,
                destination="addr_test1service",
                tx_hash=tx,
                validator_message="",
                timestamp=f"2026-12-12T16:{minute:02d}:00+00:00",
            )

        vault_client = MagicMock()
        vault_client.real_mode = True
        vault_client.get_historical_payment_logs.return_value = []
        session_logs = [
            entry("pay", 7.0, tx_hash, 1),
            entry("download", 0.0, tx_hash, 2),
            entry("attack-1", 7.0, None, 3),
            entry("attack-2", 7.0, None, 4),
        ]
        with (
            patch.object(agent_routes, "vault_client", vault_client),
            patch.object(agent_routes, "_execution_logs", session_logs),
        ):
            logs = self.client.get("/api/agent/logs").json()

        self.assertEqual(
            [log["step"] for log in logs], ["attack-2", "attack-1", "pay"]
        )
        self.assertEqual(logs[-1]["amount_ada"], 7.0)

    def test_logs_fall_back_to_session_memory_when_koios_fails(self) -> None:
        vault_client = AgentVaultClient.__new__(AgentVaultClient)
        vault_client._real_mode = True
        vault_client._history_lock = RLock()
        vault_client._history_cache = {}
        session_log = AgentExecutionLog(
            id="session-log",
            step="Pay Masumi x402 request",
            status="SUCCESS",
            amount_ada=1.0,
            destination="addr_test1destination",
            tx_hash="33" * 32,
            validator_message="Submitted in this session",
            timestamp=datetime.now(timezone.utc).isoformat(),
        )
        koios_client = MagicMock()
        koios_client.post.side_effect = httpx.ConnectError("Koios unavailable")
        koios_context = MagicMock()
        koios_context.__enter__.return_value = koios_client
        koios_context.__exit__.return_value = None

        with (
            patch.object(agent_routes, "vault_client", vault_client),
            patch.object(agent_routes, "_execution_logs", [session_log]),
            patch(
                "BACKEND.models.vault_client.httpx.Client",
                return_value=koios_context,
            ),
        ):
            response = self.client.get("/api/agent/logs")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([entry["id"] for entry in response.json()], ["session-log"])


if __name__ == "__main__":
    unittest.main()
