import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
import importlib
from pathlib import Path
import sys
from threading import RLock
import time
from typing import Any, Literal
from uuid import uuid4

import httpx
from pycardano import (
    Address,
    Network,
    PointerAddress,
    ScriptHash,
    VerificationKeyHash,
)

from BACKEND.schemas.vault_schemas import (
    AgentExecutionLog,
    AgentVaultSummary,
    PaymentRequest,
    VaultRulesState,
)
from BACKEND.settings import settings


LOVELACE_PER_ADA = 1_000_000
HISTORY_CACHE_SECONDS = 30.0
TX_INFO_BATCH_SIZE = 100
# A payment spends the vault UTxO, so the next one must wait until the new UTxO
# is on chain (15-70 s on preprod). The total stays below the 120 s after which
# Vercel drops a proxied request.
PAYMENT_WAIT_SECONDS = 75.0
PAYMENT_POLL_SECONDS = 5.0
_SLOT_OFFSETS = {
    "preprod": 1_655_683_200,
    "preview": 1_666_656_000,
    "mainnet": 1_591_566_291,
}


class ValidatorRejectionError(Exception):
    """Raised when a payment violates the local or on-chain vault validator."""


@dataclass(frozen=True)
class OnChainVaultState:
    utxo: str
    lovelace: int
    owner: str
    agent: str
    allowed: list[str]
    period_ms: int
    max_spend: int
    max_fee: int
    period_end: int
    spent: int


@dataclass(frozen=True)
class PendingPayment:
    input_utxo: str
    period_end: int
    spent_after: int
    tx_hash: str
    until_slot: int

    def is_waiting(self, vault_utxo: str, period_end: int, tip_slot: int) -> bool:
        """False once the payment is on chain, or once it has expired and can
        no longer get there."""
        return (
            self.input_utxo == vault_utxo
            and self.period_end == period_end
            and tip_slot <= self.until_slot
        )


def _constructor(value: Any) -> tuple[int, list[Any]]:
    import cbor2

    if not isinstance(value, cbor2.CBORTag):
        raise ValueError("Expected a Plutus constructor")
    if 121 <= value.tag <= 127:
        return value.tag - 121, value.value
    if 1280 <= value.tag <= 1400:
        return value.tag - 1280 + 7, value.value
    if value.tag == 102 and isinstance(value.value, list) and len(value.value) == 2:
        return int(value.value[0]), value.value[1]
    raise ValueError(f"Unsupported Plutus constructor tag: {value.tag}")


def _decode_credential(value: Any) -> Any:
    index, fields = _constructor(value)
    if len(fields) != 1 or not isinstance(fields[0], bytes):
        raise ValueError("Invalid Plutus credential")
    if index == 0:
        return VerificationKeyHash(fields[0])
    if index == 1:
        return ScriptHash(fields[0])
    raise ValueError(f"Unsupported Plutus credential constructor: {index}")


def _decode_allowed_address(value: Any, network: Network) -> str:
    address_constructor, fields = _constructor(value)
    if address_constructor != 0 or len(fields) != 2:
        raise ValueError("Invalid Plutus Address datum")

    payment_part = _decode_credential(fields[0])
    staking_part = None
    option_constructor, option_fields = _constructor(fields[1])
    if option_constructor == 0:
        if len(option_fields) != 1:
            raise ValueError("Invalid Plutus Some stake credential")
        stake_constructor, stake_fields = _constructor(option_fields[0])
        if stake_constructor == 0 and len(stake_fields) == 1:
            staking_part = _decode_credential(stake_fields[0])
        elif stake_constructor == 1 and len(stake_fields) == 3:
            if any(not isinstance(item, int) for item in stake_fields):
                raise ValueError("Invalid Plutus pointer stake credential")
            staking_part = PointerAddress(*(int(item) for item in stake_fields))
        else:
            raise ValueError("Unsupported Plutus stake credential")
    elif option_constructor != 1 or option_fields:
        raise ValueError("Invalid Plutus Option stake credential")

    return str(
        Address(
            payment_part=payment_part,
            staking_part=staking_part,
            network=network,
        )
    )


def _normalize_address(address: str) -> str:
    return str(Address.decode(address.strip()))


def _normalize_token_name(token_name: str | None = None) -> str:
    value = settings.vault_token_name if token_name is None else token_name
    normalized = value.strip().lower()
    try:
        token_bytes = bytes.fromhex(normalized)
    except ValueError as exc:
        raise ValueError("Vault token_name must be hexadecimal") from exc
    if not token_bytes or len(token_bytes) > 32 or token_bytes.hex() != normalized:
        raise ValueError("Vault token_name must contain 1 to 32 bytes of hexadecimal")
    return normalized


def _decode_vault_utxo(
    vault_utxo: dict[str, Any], network: Network
) -> OnChainVaultState:
    import cbor2

    inline_datum = vault_utxo.get("inline_datum")
    if not isinstance(inline_datum, dict) or not inline_datum.get("bytes"):
        raise RuntimeError("Vault NFT UTxO has no inline datum")
    datum = cbor2.loads(bytes.fromhex(inline_datum["bytes"]))
    fields = getattr(datum, "value", None)
    if not isinstance(fields, list) or len(fields) != 8:
        raise RuntimeError("VaultDatum must contain exactly eight fields")
    if not isinstance(fields[0], bytes) or not isinstance(fields[1], bytes):
        raise RuntimeError("VaultDatum owner and agent must be key hashes")
    if not isinstance(fields[2], list):
        raise RuntimeError("VaultDatum allowed field must be a list")

    allowed = [
        _decode_allowed_address(address, network)
        for address in fields[2]
    ]
    return OnChainVaultState(
        utxo=f"{vault_utxo['tx_hash']}#{vault_utxo['tx_index']}",
        lovelace=int(vault_utxo["value"]),
        owner=bytes(fields[0]).hex(),
        agent=bytes(fields[1]).hex(),
        allowed=allowed,
        period_ms=int(fields[3]),
        max_spend=int(fields[4]),
        max_fee=int(fields[5]),
        period_end=int(fields[6]),
        spent=int(fields[7]),
    )


def _vault_token_names(utxo: Any, policy_id: str) -> list[str]:
    if not isinstance(utxo, dict):
        return []
    assets = utxo.get("asset_list")
    if not isinstance(assets, list):
        return []

    token_names = []
    for asset in assets:
        if not isinstance(asset, dict):
            continue
        asset_policy_id = asset.get("policy_id")
        if not isinstance(asset_policy_id, str) or asset_policy_id.lower() != policy_id:
            continue
        quantity = asset.get("quantity")
        if quantity is not None:
            try:
                if int(quantity) <= 0:
                    continue
            except (TypeError, ValueError):
                continue
        asset_name = asset.get("asset_name")
        if not isinstance(asset_name, str):
            continue
        try:
            token_names.append(_normalize_token_name(asset_name))
        except ValueError:
            continue
    return token_names


def _koios_output_address(output: dict[str, Any]) -> str | None:
    for field in ("address", "payment_addr"):
        address = output.get(field)
        if isinstance(address, str) and address.strip():
            return address.strip()
        if isinstance(address, dict):
            bech32 = address.get("bech32") or address.get("address")
            if isinstance(bech32, str) and bech32.strip():
                return bech32.strip()
    return None


def _is_tx_hash(value: str) -> bool:
    if len(value) != 64:
        return False
    try:
        return len(bytes.fromhex(value)) == 32
    except ValueError:
        return False


class AgentVaultClient:
    def __init__(self, initial_state: VaultRulesState):
        self._state = initial_state.model_copy(deep=True)
        self._lock = RLock()
        self._onchain_payment_lock = RLock()
        self._history_lock = RLock()
        self._history_cache: dict[
            str, tuple[float, list[AgentExecutionLog]]
        ] = {}
        self._tx3: Any | None = None
        self._real_mode = False
        self._pending_payments: dict[str, PendingPayment] = {}
        self._max_fee_by_token_name: dict[str, float] = {}

        if not settings.use_onchain_tx3:
            print("USE_ONCHAIN_TX3=False; AgentVault payments use local simulation.")
            return
        if not settings.dmtr_api_key.strip():
            print("DMTR_API_KEY is empty; AgentVault payments use local simulation.")
            return

        python_client_dir = (
            Path(__file__).resolve().parents[2]
            / "off-chain"
            / "python"
        )
        if str(python_client_dir) not in sys.path:
            sys.path.insert(0, str(python_client_dir))
        try:
            self._tx3 = importlib.import_module("agent_pay")
        except ImportError as exc:
            print(
                "Tx3 generated agent_vault client is unavailable; "
                f"using local simulation instead: {exc}",
                file=sys.stderr,
            )
            return

        self._real_mode = True

    @property
    def real_mode(self) -> bool:
        return self._real_mode

    @property
    def execution_mode(self) -> Literal["onchain", "simulation"]:
        return "onchain" if self._real_mode else "simulation"

    @property
    def max_fee_ada(self) -> float:
        with self._lock:
            return self._state.max_fee_ada

    def get_max_fee_ada(self, token_name: str | None = None) -> float:
        if not self._real_mode:
            return self.max_fee_ada
        selected_token_name = _normalize_token_name(token_name)
        with self._lock:
            return self._max_fee_by_token_name.get(selected_token_name, 0.0)

    def get_state(self, token_name: str | None = None) -> VaultRulesState:
        selected_token_name = _normalize_token_name(token_name)
        if self._real_mode:
            if settings.cardano_network != "preprod":
                raise RuntimeError(
                    "On-chain vault reads are restricted to CARDANO_NETWORK=preprod"
                )
            chain_state, tip_slot = self._fetch_onchain_state(selected_token_name)
            spent = self._current_period_spent(chain_state, tip_slot)
            period_end = self._current_period_end(chain_state, tip_slot)
            with self._lock:
                self._max_fee_by_token_name[selected_token_name] = (
                    chain_state.max_fee / LOVELACE_PER_ADA
                )
                pending = self._pending_payments.get(selected_token_name)
                if pending is not None:
                    if pending.is_waiting(chain_state.utxo, period_end, tip_slot):
                        spent = max(spent, pending.spent_after)
                    else:
                        self._pending_payments.pop(selected_token_name, None)
            return VaultRulesState(
                period_limit_ada=chain_state.max_spend / LOVELACE_PER_ADA,
                spent_in_period_ada=spent / LOVELACE_PER_ADA,
                max_fee_ada=chain_state.max_fee / LOVELACE_PER_ADA,
                whitelisted_destinations=chain_state.allowed,
                is_revoked=False,
                execution_mode=self.execution_mode,
            )

        with self._lock:
            return self._state.model_copy(
                deep=True,
                update={"execution_mode": self.execution_mode},
            )

    def reset_period_spending(self) -> VaultRulesState:
        if self._real_mode:
            return self.get_state()

        with self._lock:
            self._state.spent_in_period_ada = 0.0
            return self._state.model_copy(
                deep=True,
                update={"execution_mode": self.execution_mode},
            )

    def execute_vault_payment(
        self,
        request: PaymentRequest,
        token_name: str | None = None,
    ) -> str:
        """Submit through Tx3 in real mode, otherwise enforce the local demo rules."""
        if self._real_mode:
            return self._execute_onchain_payment(request, token_name)

        with self._lock:
            if self._state.is_revoked:
                raise ValidatorRejectionError("ScriptFailure: Vault has been revoked")

            if request.destination_address not in self._state.whitelisted_destinations:
                raise ValidatorRejectionError(
                    "ScriptFailure: Destination not in whitelist"
                )

            charge_ada = request.amount_ada + self._state.max_fee_ada
            if self._state.spent_in_period_ada + charge_ada > self._state.period_limit_ada:
                raise ValidatorRejectionError(
                    "ScriptFailure: Period spending limit exceeded"
                )

            self._state.spent_in_period_ada += charge_ada

        return uuid4().hex + uuid4().hex

    def _execute_onchain_payment(
        self,
        request: PaymentRequest,
        token_name: str | None = None,
    ) -> str:
        deadline = time.monotonic() + PAYMENT_WAIT_SECONDS
        if not self._onchain_payment_lock.acquire(timeout=PAYMENT_WAIT_SECONDS):
            raise RuntimeError("Another payment is in progress; try again in a minute")
        try:
            return self._execute_onchain_payment_locked(request, token_name, deadline)
        finally:
            self._onchain_payment_lock.release()

    def _wait_for_vault(
        self, token_name: str, deadline: float
    ) -> tuple[OnChainVaultState, int]:
        """Read the vault, waiting for our previous payment to be on chain."""
        while True:
            vault, tip_slot = self._fetch_onchain_state(token_name)
            period_end = self._current_period_end(vault, tip_slot)
            with self._lock:
                pending = self._pending_payments.get(token_name)
                if pending is None:
                    return vault, tip_slot
                if not pending.is_waiting(vault.utxo, period_end, tip_slot):
                    self._pending_payments.pop(token_name, None)
                    return vault, tip_slot
            if time.monotonic() + PAYMENT_POLL_SECONDS > deadline:
                raise RuntimeError(
                    f"Tx {pending.tx_hash} was submitted; waiting for the vault UTxO to update"
                )
            time.sleep(PAYMENT_POLL_SECONDS)

    def _execute_onchain_payment_locked(
        self,
        request: PaymentRequest,
        token_name: str | None = None,
        deadline: float = 0.0,
    ) -> str:
        if self._tx3 is None:
            raise RuntimeError("Tx3 client was not initialized")
        if settings.cardano_network != "preprod":
            raise RuntimeError(
                "On-chain Tx3 payments are restricted to CARDANO_NETWORK=preprod"
            )
        if not settings.agent_mnemonic.strip():
            raise RuntimeError("AGENT_MNEMONIC is required for on-chain Tx3 payments")

        selected_token_name = _normalize_token_name(token_name)
        vault, tip_slot = self._wait_for_vault(selected_token_name, deadline)
        with self._lock:
            self._max_fee_by_token_name[selected_token_name] = (
                vault.max_fee / LOVELACE_PER_ADA
            )

        period_end, spent_before, until_slot = self._payment_period(vault, tip_slot)
        payout_value = Decimal(str(request.amount_ada)) * LOVELACE_PER_ADA
        if payout_value != payout_value.to_integral_value():
            raise ValueError("Payment amount must have at most six decimal places")
        payout = int(payout_value)
        charge = payout + vault.max_fee
        if spent_before + charge > vault.max_spend:
            raise ValidatorRejectionError(
                "ScriptFailure: Period spending limit exceeded"
            )
        destination_address = _normalize_address(request.destination_address)
        request = request.model_copy(
            update={"destination_address": destination_address}
        )

        try:
            env, script_hash = self._tx3.script_env()
            if script_hash.lower() != settings.vault_policy_id.lower():
                raise RuntimeError(
                    "Configured VAULT_POLICY_ID does not match blueprint script hash"
                )
            blueprint_address = self._tx3.vault_address(
                script_hash,
                settings.cardano_network,
            )
            if blueprint_address != settings.vault_script_address:
                raise RuntimeError(
                    "Configured VAULT_SCRIPT_ADDRESS does not match blueprint network/address"
                )
            tx_hash = asyncio.run(
                self._submit_tx3_payment(
                    request=request,
                    payout=payout,
                    token_name=selected_token_name,
                    period_end=period_end,
                    spent_before=spent_before,
                    tip_slot=tip_slot,
                    until_slot=until_slot,
                    env=env,
                )
            )
        except Exception as exc:
            if self._is_script_failure(exc):
                raise ValidatorRejectionError(
                    f"ScriptFailure: {self._script_failure_message(exc)}"
                ) from exc
            raise

        with self._lock:
            self._pending_payments[selected_token_name] = PendingPayment(
                input_utxo=vault.utxo,
                period_end=period_end,
                spent_after=spent_before + charge,
                tx_hash=tx_hash,
                until_slot=until_slot,
            )
            self._state.spent_in_period_ada = (
                spent_before + charge
            ) / LOVELACE_PER_ADA
            self._state.period_limit_ada = vault.max_spend / LOVELACE_PER_ADA
            self._state.max_fee_ada = vault.max_fee / LOVELACE_PER_ADA
            self._state.whitelisted_destinations = vault.allowed
            self._state.is_revoked = False

        return tx_hash

    async def _submit_tx3_payment(
        self,
        *,
        request: PaymentRequest,
        payout: int,
        token_name: str,
        period_end: int,
        spent_before: int,
        tip_slot: int,
        until_slot: int,
        env: dict[str, str],
    ) -> str:
        from tx3_sdk import CardanoSigner, ClientOptions, Party

        from BACKEND.models.cardano_wallet import agent_wallet_info

        address = agent_wallet_info.address
        signer = CardanoSigner.from_mnemonic(address, settings.agent_mnemonic.strip())
        tx3_client = self._tx3.Client(
            ClientOptions(
                endpoint=settings.trp_url,
                headers={"dmtr-api-key": settings.dmtr_api_key},
            ),
            self._tx3.Profile(settings.cardano_network),
        )
        builder = (
            tx3_client.with_vault(Party.address(settings.vault_script_address))
            .with_agent(Party.signer(signer))
            .agent_pay(
                self._tx3.AgentPayParams(
                    token_name=bytes.fromhex(token_name),
                    to=request.destination_address,
                    payout=payout,
                    period_end=period_end,
                    spent_before=spent_before,
                    from_slot=tip_slot,
                    until_slot=until_slot,
                )
            )
            .env(env)
        )

        submitted = None
        try:
            resolved = await builder.resolve()
            signed = await resolved.sign()
            submitted = await signed.submit()
            return submitted.hash
        finally:
            if submitted is not None:
                await submitted.trp.close()

    def list_agent_vaults(self) -> list[AgentVaultSummary]:
        if settings.cardano_network != "preprod":
            raise RuntimeError(
                "On-chain vault reads are restricted to CARDANO_NETWORK=preprod"
            )
        network = (
            Network.MAINNET
            if settings.cardano_network == "mainnet"
            else Network.TESTNET
        )
        from BACKEND.models.cardano_wallet import agent_wallet_info

        with httpx.Client(timeout=30.0) as client:
            utxos = self._fetch_vault_utxos(client)
            matches: list[tuple[str, OnChainVaultState]] = []
            policy_id = settings.vault_policy_id.lower()
            for utxo in utxos:
                token_names = _vault_token_names(utxo, policy_id)
                if not token_names:
                    continue
                state = _decode_vault_utxo(utxo, network)
                if state.agent.lower() != agent_wallet_info.pub_key_hash.lower():
                    continue
                matches.extend((token_name, state) for token_name in token_names)

            if not matches:
                return []
            tip_slot = self._fetch_tip_slot(client)

        result = []
        for token_name, state in matches:
            spent = self._current_period_spent(state, tip_slot)
            result.append(
                AgentVaultSummary(
                    token_name=token_name,
                    utxo=state.utxo,
                    period_limit_ada=state.max_spend / LOVELACE_PER_ADA,
                    spent_in_period_ada=spent / LOVELACE_PER_ADA,
                    max_fee_ada=state.max_fee / LOVELACE_PER_ADA,
                    whitelisted_destinations=state.allowed,
                    is_revoked=False,
                    execution_mode=self.execution_mode,
                )
            )
        return result

    def get_historical_payment_logs(
        self, token_name: str | None = None
    ) -> list[AgentExecutionLog]:
        if not self._real_mode:
            return []

        selected_token_name = _normalize_token_name(token_name)
        with self._history_lock:
            cached = self._history_cache.get(selected_token_name)
            now = time.monotonic()
            if cached is not None and now - cached[0] < HISTORY_CACHE_SECONDS:
                return [entry.model_copy(deep=True) for entry in cached[1]]

            try:
                entries = self._fetch_historical_payment_logs(selected_token_name)
            except (
                httpx.HTTPError,
                KeyError,
                OverflowError,
                RuntimeError,
                TypeError,
                ValueError,
            ):
                entries = []

            self._history_cache[selected_token_name] = (
                time.monotonic(),
                entries,
            )
            return [entry.model_copy(deep=True) for entry in entries]

    def _fetch_historical_payment_logs(
        self, token_name: str
    ) -> list[AgentExecutionLog]:
        with httpx.Client(timeout=15.0) as client:
            tx_hashes = self._fetch_asset_transaction_hashes(client, token_name)
            if not tx_hashes:
                return []
            transactions = self._fetch_transaction_info(client, tx_hashes)

        network = (
            Network.MAINNET
            if settings.cardano_network == "mainnet"
            else Network.TESTNET
        )
        return self._payment_logs_from_transactions(
            transactions,
            token_name=token_name,
            network=network,
        )

    @staticmethod
    def _fetch_asset_transaction_hashes(
        client: httpx.Client, token_name: str
    ) -> list[str]:
        response = client.post(
            f"{settings.koios_url.rstrip('/')}/asset_txs",
            headers={"Content-Type": "application/json"},
            # Without _history Koios returns only the mint and the latest tx,
            # not every tx that moved the vault NFT.
            json={
                "_asset_policy": settings.vault_policy_id,
                "_asset_name": token_name,
                "_history": True,
            },
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, list):
            raise RuntimeError("Koios asset_txs response was not a list")

        tx_hashes = []
        seen: set[str] = set()
        for item in payload:
            tx_hash = item if isinstance(item, str) else (
                item.get("tx_hash") if isinstance(item, dict) else None
            )
            if not isinstance(tx_hash, str):
                continue
            normalized = tx_hash.strip().lower()
            if not _is_tx_hash(normalized):
                continue
            if normalized not in seen:
                seen.add(normalized)
                tx_hashes.append(normalized)
        return tx_hashes

    @staticmethod
    def _fetch_transaction_info(
        client: httpx.Client, tx_hashes: list[str]
    ) -> list[dict[str, Any]]:
        transactions = []
        for offset in range(0, len(tx_hashes), TX_INFO_BATCH_SIZE):
            batch = tx_hashes[offset : offset + TX_INFO_BATCH_SIZE]
            response = client.post(
                f"{settings.koios_url.rstrip('/')}/tx_info",
                headers={"Content-Type": "application/json"},
                # _assets fills asset_list (to find the vault output by its
                # NFT); _scripts + _bytecode fill inline_datum.bytes.
                json={
                    "_tx_hashes": batch,
                    "_assets": True,
                    "_scripts": True,
                    "_bytecode": True,
                },
            )
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, list):
                raise RuntimeError("Koios tx_info response was not a list")
            transactions.extend(
                transaction
                for transaction in payload
                if isinstance(transaction, dict)
            )
        return transactions

    def _payment_logs_from_transactions(
        self,
        transactions: list[dict[str, Any]],
        *,
        token_name: str,
        network: Network,
    ) -> list[AgentExecutionLog]:
        logs = []
        seen: set[str] = set()
        policy_id = settings.vault_policy_id.lower()
        vault_address = settings.vault_script_address.strip().lower()

        for transaction in transactions:
            tx_hash = transaction.get("tx_hash")
            if not isinstance(tx_hash, str):
                continue
            tx_hash = tx_hash.strip().lower()
            if not _is_tx_hash(tx_hash):
                continue
            if tx_hash in seen:
                continue

            tx_timestamp = transaction.get("tx_timestamp")
            try:
                timestamp = datetime.fromtimestamp(
                    float(tx_timestamp),
                    tz=timezone.utc,
                ).isoformat()
            except (OSError, OverflowError, TypeError, ValueError):
                continue

            outputs = transaction.get("outputs")
            if not isinstance(outputs, list) or not outputs:
                outputs = transaction.get("tx_outputs")
            if not isinstance(outputs, list):
                continue

            vault_state = None
            for output_index, output in enumerate(outputs):
                if not isinstance(output, dict):
                    continue
                address = _koios_output_address(output)
                if (
                    address is None
                    or address.strip().lower() != vault_address
                    or token_name not in _vault_token_names(output, policy_id)
                ):
                    continue

                inline_datum = output.get("inline_datum")
                if isinstance(inline_datum, str):
                    inline_datum = {"bytes": inline_datum}
                try:
                    vault_state = _decode_vault_utxo(
                        {
                            "tx_hash": tx_hash,
                            "tx_index": output.get("tx_index", output_index),
                            "value": output.get("value", "0"),
                            "inline_datum": inline_datum,
                        },
                        network,
                    )
                except (KeyError, TypeError, ValueError, RuntimeError):
                    continue
                break

            if vault_state is None:
                continue

            allowed = {
                address.strip().lower()
                for address in vault_state.allowed
            }
            payment = None
            for output in outputs:
                if not isinstance(output, dict):
                    continue
                address = _koios_output_address(output)
                if (
                    address is None
                    or address.strip().lower() == vault_address
                    or address.strip().lower() not in allowed
                ):
                    continue
                try:
                    decoded_address = Address.decode(address)
                    payment_part = decoded_address.payment_part
                    if (
                        isinstance(payment_part, VerificationKeyHash)
                        and bytes(payment_part).hex() == vault_state.owner.lower()
                    ):
                        continue
                    amount_ada = int(output["value"]) / LOVELACE_PER_ADA
                except (KeyError, TypeError, ValueError):
                    continue
                if amount_ada > 0:
                    payment = (address, amount_ada)
                    break

            if payment is None:
                continue

            destination, amount_ada = payment
            logs.append(
                AgentExecutionLog(
                    id=tx_hash,
                    step="Pay Masumi x402 request",
                    status="SUCCESS",
                    amount_ada=amount_ada,
                    destination=destination,
                    tx_hash=tx_hash,
                    validator_message="Verified on Cardano Preprod",
                    timestamp=timestamp,
                )
            )
            seen.add(tx_hash)
        return logs

    def _fetch_vault_utxos(self, client: httpx.Client) -> list[dict[str, Any]]:
        response = client.post(
            f"{settings.koios_url.rstrip('/')}/address_utxos",
            headers={"Content-Type": "application/json"},
            json={
                "_addresses": [settings.vault_script_address],
                "_extended": True,
            },
        )
        response.raise_for_status()
        utxos = response.json()
        if not isinstance(utxos, list):
            raise RuntimeError("Koios address_utxos response was not a list")
        return utxos

    @staticmethod
    def _fetch_tip_slot(client: httpx.Client) -> int:
        response = client.get(f"{settings.koios_url.rstrip('/')}/tip")
        response.raise_for_status()
        tip_payload = response.json()
        if not isinstance(tip_payload, list) or not tip_payload:
            raise RuntimeError("Koios tip response was empty")
        return int(tip_payload[0]["abs_slot"])

    def _fetch_onchain_state(
        self, token_name: str | None = None
    ) -> tuple[OnChainVaultState, int]:
        selected_token_name = _normalize_token_name(token_name)
        network = (
            Network.MAINNET
            if settings.cardano_network == "mainnet"
            else Network.TESTNET
        )
        with httpx.Client(timeout=30.0) as client:
            utxos = self._fetch_vault_utxos(client)
            vault_utxo = next(
                (
                    utxo
                    for utxo in utxos
                    if selected_token_name
                    in _vault_token_names(utxo, settings.vault_policy_id.lower())
                ),
                None,
            )
            if vault_utxo is None:
                raise ValidatorRejectionError(
                    "ScriptFailure: Vault NFT not found; vault may be revoked"
                )
            state = _decode_vault_utxo(vault_utxo, network)
            return state, self._fetch_tip_slot(client)

    def _payment_period(
        self, vault: OnChainVaultState, tip_slot: int
    ) -> tuple[int, int, int]:
        period_end = self._current_period_end(vault, tip_slot)
        spent_before = vault.spent if vault.period_end == period_end else 0
        slot_offset = _SLOT_OFFSETS[settings.cardano_network]
        time_ms = (tip_slot + slot_offset) * 1000
        until_slot = tip_slot + min(
            300,
            (period_end - time_ms) // 1000 - 1,
        )
        if until_slot <= tip_slot:
            raise RuntimeError("The vault budget period ends imminently; retry shortly")
        return period_end, spent_before, until_slot

    @staticmethod
    def _current_period_end(vault: OnChainVaultState, tip_slot: int) -> int:
        slot_offset = _SLOT_OFFSETS.get(settings.cardano_network)
        if slot_offset is None:
            raise RuntimeError(
                f"Unsupported Cardano network for Tx3: {settings.cardano_network}"
            )
        if vault.period_ms <= 0:
            raise RuntimeError("VaultDatum period_ms must be greater than zero")
        time_ms = (tip_slot + slot_offset) * 1000
        return (time_ms // vault.period_ms + 1) * vault.period_ms

    @staticmethod
    def _current_period_spent(vault: OnChainVaultState, tip_slot: int) -> int:
        current_period_end = AgentVaultClient._current_period_end(vault, tip_slot)
        return vault.spent if vault.period_end == current_period_end else 0

    @staticmethod
    def _is_script_failure(exc: Exception) -> bool:
        return (
            getattr(exc, "code", None) == -32003
            or "tx script returned failure" in str(exc).lower()
        )

    @staticmethod
    def _script_failure_message(exc: Exception) -> str:
        code = getattr(exc, "code", None)
        if code is not None:
            message = getattr(exc, "message", None) or str(exc)
            data = getattr(exc, "data", None)
            return (
                f"TRP JSON-RPC {type(exc).__name__}: code={code}, "
                f"message={message!r}, data={data!r}"
            )
        return str(exc)
