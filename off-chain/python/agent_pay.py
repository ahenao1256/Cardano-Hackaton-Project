"""Agent side of AgentVault in Python: pay from a vault with the Tx3 Python SDK.

A reference for the backend agent (BACKEND/). Verified on preprod: payments
signed with a CIP-1852 mnemonic derived like BACKEND/models/cardano_wallet.py
confirm, and the validator rejects a payee outside the allow-list and an
over-budget payment.

Setup (from off-chain/):
    just -f ../on-chain/Justfile build           # blueprint/plutus.json (aiken v1.1.24)
    pip install -r python/requirements.txt

The typed client `python/agent_vault/` is generated from agent_vault.tx3 by
`trix codegen --plugin python-client` and committed, so no tx3 toolchain is
needed to use it; after changing the .tx3, refresh it with `just python-client`.

    python python/agent_pay.py state <token_hex>
    python python/agent_pay.py pay   <token_hex> <to_address> <lovelace>

A rejected payment exits with "REJECTED: ... tx script returned failure"
(TRP error -32003): that is the validator saying no. Submitting takes ~3.5 s
on preprod and confirming 15-70 s; the script waits for confirmation.

Environment:
    TRP_URL, TRP_API_KEY      Tx3 TRP endpoint (preprod: Demeter) and its key
    KOIOS_URL                 Koios base URL (preprod: https://preprod.koios.rest/api/v1)
    CARDANO_NETWORK           preprod | preview | mainnet (default preprod)
    AGENT_ADDRESS             the agent's address
    AGENT_MNEMONIC            CIP-1852 phrase (pycardano m/1852'/1815'/0'/0/0), or
    AGENT_PRIVATE_KEY         raw ed25519 key, hex
    BLUEPRINT                 blueprint/plutus.json (default: the repo's)
    TX3_PY_CLIENT             folder holding the generated `agent_vault` package
                              (default: this folder, off-chain/python)
    AGENT_PAY_TIMING=1        print how long submit and confirmation took

Mirrors `pay` in off-chain/src/cli.ts: reads the vault datum and the tip,
works out the budget period, and lets the on-chain validator decide.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path

import cbor2
import httpx

HERE = Path(__file__).resolve().parent
sys.path.insert(0, os.environ.get("TX3_PY_CLIENT", str(HERE)))
from agent_vault import AgentPayParams, Client, Profile  # noqa: E402  (generated)
from tx3_sdk import CardanoSigner, ClientOptions, Ed25519Signer, Party, PollConfig  # noqa: E402

# Public networks: 1 s slots since Shelley, unix = slot + offset.
SLOT_OFFSET = {"preprod": 1655683200, "preview": 1666656000, "mainnet": 1591566291}


@dataclass
class VaultState:
    utxo: str
    lovelace: int
    owner: str
    agent: str
    allowed_count: int
    period_ms: int
    max_spend: int
    max_fee: int
    period_end: int
    spent: int


def script_env() -> tuple[dict[str, str], str]:
    """The Tx3 env (validator hash + script) from the CIP-57 blueprint."""
    bp = json.loads(Path(os.environ.get("BLUEPRINT", HERE.parent.parent / "blueprint" / "plutus.json")).read_text())
    v = next(x for x in bp["validators"] if x["title"].endswith("agent_vault.spend"))
    return {"vault_policy": v["hash"], "vault_script": v["compiledCode"]}, v["hash"]


def vault_address(script_hash: str, network: str) -> str:
    from pycardano import Address, Network, ScriptHash

    net = Network.MAINNET if network == "mainnet" else Network.TESTNET
    return str(Address(payment_part=ScriptHash(bytes.fromhex(script_hash)), network=net))


def koios(path: str, body: dict | None = None) -> list:
    base = os.environ["KOIOS_URL"].rstrip("/")
    r = httpx.post(base + path, json=body, timeout=30) if body else httpx.get(base + path, timeout=30)
    r.raise_for_status()
    return r.json()


def vault_state(address: str, script_hash: str, token: str) -> VaultState:
    unit = script_hash + token
    for u in koios("/address_utxos", {"_addresses": [address], "_extended": True}):
        if any(a["policy_id"] + (a["asset_name"] or "") == unit for a in u.get("asset_list") or []):
            datum = cbor2.loads(bytes.fromhex(u["inline_datum"]["bytes"]))
            f = datum.value  # Constr 0 (tag 121): the VaultDatum fields in order
            return VaultState(
                utxo=f"{u['tx_hash']}#{u['tx_index']}",
                lovelace=int(u["value"]),
                owner=f[0].hex(),
                agent=f[1].hex(),
                allowed_count=len(f[2]),
                period_ms=f[3],
                max_spend=f[4],
                max_fee=f[5],
                period_end=f[6],
                spent=f[7],
            )
    raise SystemExit(f"no vault with NFT {unit} at {address}")


def agent_party() -> Party:
    address = os.environ["AGENT_ADDRESS"]
    phrase = os.environ.get("AGENT_MNEMONIC", "").strip()
    signer = (
        CardanoSigner.from_mnemonic(address, phrase)
        if phrase
        else Ed25519Signer.from_hex(address, os.environ["AGENT_PRIVATE_KEY"])
    )
    return Party.signer(signer)


async def pay(token: str, to: str, lovelace: int) -> str:
    t0 = time.monotonic()
    network = os.environ.get("CARDANO_NETWORK", "preprod")
    env, script_hash = script_env()
    address = vault_address(script_hash, network)
    v = vault_state(address, script_hash, token)

    tip_slot = koios("/tip")[0]["abs_slot"]
    time_ms = (tip_slot + SLOT_OFFSET[network]) * 1000
    period_end = (time_ms // v.period_ms + 1) * v.period_ms
    spent_before = v.spent if v.period_end == period_end else 0
    until_slot = tip_slot + min(300, (period_end - time_ms) // 1000 - 1)
    if until_slot <= tip_slot:
        raise SystemExit("the budget period ends in a second; retry shortly")

    key = os.environ.get("TRP_API_KEY")
    client = (
        Client(ClientOptions(endpoint=os.environ["TRP_URL"], headers={"dmtr-api-key": key} if key else {}), Profile(network))
        .with_vault(Party.address(address))
        .with_agent(agent_party())
    )
    builder = client.agent_pay(
        AgentPayParams(
            token_name=bytes.fromhex(token),
            to=to,
            payout=lovelace,
            period_end=period_end,
            spent_before=spent_before,
            from_slot=tip_slot,
            until_slot=until_slot,
        )
    ).env(env)
    submitted = await (await (await builder.resolve()).sign()).submit()
    t_submit = time.monotonic() - t0
    try:
        await submitted.wait_for_confirmed(PollConfig(attempts=60, delay_seconds=5))
    except Exception as err:  # already submitted: surface the hash before anyone retries
        raise SystemExit(f"tx {submitted.hash} was submitted but its confirmation failed ({err}); check it before retrying")
    if os.environ.get("AGENT_PAY_TIMING"):
        print(f"timing: submitted in {t_submit:.1f}s, confirmed in {time.monotonic() - t0:.1f}s", file=sys.stderr)
    return submitted.hash


def main() -> None:
    cmd, *a = sys.argv[1:] or [""]
    if cmd == "state" and len(a) == 1:
        env, h = script_env()
        print(json.dumps(vault_state(vault_address(h, os.environ.get("CARDANO_NETWORK", "preprod")), h, a[0]).__dict__, indent=2))
    elif cmd == "pay" and len(a) == 3:
        try:
            print("Paid", a[2], "lovelace to", a[1], "tx:", asyncio.run(pay(a[0], a[1], int(a[2]))))
        except SystemExit:
            raise
        except Exception as err:
            raise SystemExit(f"REJECTED: {type(err).__name__}: {err}")
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
