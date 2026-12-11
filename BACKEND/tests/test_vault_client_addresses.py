import unittest
from threading import RLock
from unittest.mock import AsyncMock, Mock, patch

from pycardano import Address, Network, VerificationKeyHash
from tx3_sdk.trp.errors import GenericRpcError

from BACKEND.models.vault_client import (
    AgentVaultClient,
    OnChainVaultState,
    ValidatorRejectionError,
    _normalize_address,
)
from BACKEND.schemas.vault_schemas import PaymentRequest, VaultRulesState


class NormalizeAddressTests(unittest.TestCase):
    def test_strips_whitespace_and_normalizes_bech32_case(self) -> None:
        address = "addr_test1vqyhmp6pdq4r8x4ccvec9wmdu22gth6d8492c54jzzugzmcxduf8j"

        self.assertEqual(_normalize_address(f"  {address.upper()}  "), address)

    def test_preserves_full_address_stake_credential(self) -> None:
        address = Address.decode(
            "addr_test1vqyhmp6pdq4r8x4ccvec9wmdu22gth6d8492c54jzzugzmcxduf8j"
        )
        address_with_stake = Address(
            payment_part=address.payment_part,
            staking_part=VerificationKeyHash(b"\x01" * 28),
            network=Network.TESTNET,
        )

        self.assertNotEqual(
            _normalize_address(str(address)),
            _normalize_address(str(address_with_stake)),
        )

    def test_onchain_payment_delegates_whitelist_rejection_to_tx3(self) -> None:
        destination = (
            "addr_test1vqyhmp6pdq4r8x4ccvec9wmdu22gth6d8492c54jzzugzmcxduf8j"
        )
        other_allowed_address = str(
            Address(
                payment_part=VerificationKeyHash(b"\x02" * 28),
                network=Network.TESTNET,
            )
        )
        client = AgentVaultClient.__new__(AgentVaultClient)
        client._lock = RLock()
        client._onchain_payment_lock = RLock()
        client._pending_payments = {}
        client._max_fee_by_token_name = {}
        client._state = VaultRulesState(
            period_limit_ada=50.0,
            spent_in_period_ada=0.0,
            whitelisted_destinations=[other_allowed_address],
            is_revoked=False,
            execution_mode="simulation",
        )
        client._tx3 = Mock()
        client._tx3.script_env.return_value = ({}, "script-policy")
        client._tx3.vault_address.return_value = "vault-script-address"
        vault = OnChainVaultState(
            utxo="tx#0",
            lovelace=100_000_000,
            owner="owner",
            agent="agent",
            allowed=[other_allowed_address],
            period_ms=86_400_000,
            max_spend=50_000_000,
            max_fee=2_000_000,
            period_end=0,
            spent=0,
        )

        with (
            patch.multiple(
                "BACKEND.models.vault_client.settings",
                cardano_network="preprod",
                agent_mnemonic="test mnemonic",
                vault_policy_id="script-policy",
                vault_script_address="vault-script-address",
            ),
            patch.object(
                client,
                "_fetch_onchain_state",
                return_value=(vault, 100),
            ) as fetch_state,
            patch.object(client, "_current_period_end", return_value=200_000_000),
            patch.object(
                client,
                "_payment_period",
                return_value=(200_000_000, 0, 200),
            ),
            patch.object(
                client,
                "_submit_tx3_payment",
                new_callable=AsyncMock,
                return_value="submitted-tx",
            ) as submit_payment,
        ):
            result = client._execute_onchain_payment_locked(
                PaymentRequest(
                    destination_address=f" {destination.upper()} ",
                    amount_ada=1.0,
                    reason="test",
                ),
                token_name="ab" * 32,
            )

        self.assertEqual(result, "submitted-tx")
        fetch_state.assert_called_once_with("ab" * 32)
        submitted_request = submit_payment.await_args.kwargs["request"]
        self.assertEqual(submitted_request.destination_address, destination)
        self.assertEqual(submit_payment.await_args.kwargs["token_name"], "ab" * 32)

    def test_rpc_script_failure_keeps_complete_error_details(self) -> None:
        rpc_error = GenericRpcError(
            code=-32003,
            message="tx script returned failure",
            data={"validator": "Destination not in whitelist"},
        )
        client = AgentVaultClient.__new__(AgentVaultClient)
        client._lock = RLock()
        client._onchain_payment_lock = RLock()
        client._pending_payments = {}
        client._max_fee_by_token_name = {}
        client._state = VaultRulesState(
            period_limit_ada=50.0,
            spent_in_period_ada=0.0,
            whitelisted_destinations=[],
            is_revoked=False,
            execution_mode="simulation",
        )
        client._tx3 = Mock()
        client._tx3.script_env.return_value = ({}, "script-policy")
        client._tx3.vault_address.return_value = "vault-script-address"
        vault = OnChainVaultState(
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

        with (
            patch.multiple(
                "BACKEND.models.vault_client.settings",
                cardano_network="preprod",
                agent_mnemonic="test mnemonic",
                vault_policy_id="script-policy",
                vault_script_address="vault-script-address",
            ),
            patch.object(client, "_fetch_onchain_state", return_value=(vault, 100)),
            patch.object(client, "_current_period_end", return_value=200_000_000),
            patch.object(
                client,
                "_payment_period",
                return_value=(200_000_000, 0, 200),
            ),
            patch.object(
                client,
                "_submit_tx3_payment",
                new_callable=AsyncMock,
                side_effect=rpc_error,
            ),
        ):
            with self.assertRaises(ValidatorRejectionError) as raised:
                client._execute_onchain_payment_locked(
                    PaymentRequest(
                        destination_address=(
                            "addr_test1vqyhmp6pdq4r8x4ccvec9wmdu22gth6d8492c54jzzugzmcxduf8j"
                        ),
                        amount_ada=1.0,
                        reason="test",
                    )
                )

        message = str(raised.exception)
        self.assertIn("code=-32003", message)
        self.assertIn("tx script returned failure", message)
        self.assertIn("Destination not in whitelist", message)


if __name__ == "__main__":
    unittest.main()
