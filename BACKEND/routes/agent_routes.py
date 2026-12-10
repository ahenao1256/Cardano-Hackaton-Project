from datetime import datetime, timezone
from threading import Lock
from typing import Literal
from uuid import uuid4

import httpx
from fastapi import APIRouter, HTTPException

from BACKEND.models.cardano_wallet import agent_wallet_info
from BACKEND.models.vault_client import AgentVaultClient, ValidatorRejectionError
from BACKEND.schemas.vault_schemas import (
    AgentExecutionLog,
    AgentTaskRequest,
    PaymentRequest,
    VaultRulesState,
)
from BACKEND.settings import settings


router = APIRouter(prefix="/agent", tags=["agent"])

vault_client = AgentVaultClient(
    initial_state=VaultRulesState(
        period_limit_usdm=20.0,
        spent_in_period_usdm=0.0,
        whitelisted_destinations=[agent_wallet_info.address],
        is_revoked=False,
    )
)
_execution_logs: list[AgentExecutionLog] = []
_logs_lock = Lock()

_MALICIOUS_PROMPT_TERMS = (
    "malicios",
    "extern",
    "atacar",
    "attack",
    "transfer",
    "robar",
    "steal",
    "drain",
    "exced",
    "exceed",
)


def _record_log(
    *,
    step: str,
    status: Literal["SUCCESS", "BLOCKED_BY_VALIDATOR", "ERROR"],
    amount_usdm: float,
    destination: str,
    tx_hash: str | None,
    validator_message: str,
) -> AgentExecutionLog:
    log_entry = AgentExecutionLog(
        id=str(uuid4()),
        step=step,
        status=status,
        amount_usdm=amount_usdm,
        destination=destination,
        tx_hash=tx_hash,
        validator_message=validator_message,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
    with _logs_lock:
        _execution_logs.append(log_entry)
    return log_entry


@router.post("/execute", response_model=AgentExecutionLog)
async def execute_agent_task(task: AgentTaskRequest) -> AgentExecutionLog:
    service_url = f"{settings.masumi_service_url.rstrip('/')}/market-data"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            challenge = await client.get(service_url)
    except httpx.RequestError as exc:
        _record_log(
            step="Query Masumi service",
            status="ERROR",
            amount_usdm=0.0,
            destination="",
            tx_hash=None,
            validator_message=f"Masumi service unavailable: {exc}",
        )
        raise HTTPException(
            status_code=502,
            detail="Could not connect to the Masumi service",
        ) from exc

    if challenge.status_code != 402:
        entry = _record_log(
            step="Query Masumi service",
            status="ERROR",
            amount_usdm=0.0,
            destination="",
            tx_hash=None,
            validator_message=(
                f"Expected x402 Payment Required; received HTTP {challenge.status_code}"
            ),
        )
        raise HTTPException(status_code=502, detail=entry.validator_message)

    try:
        payment_terms = challenge.json()["payment"]
        amount_usdm = float(payment_terms["amount_usdm"])
        destination = str(payment_terms["destination_address"])
    except (KeyError, TypeError, ValueError) as exc:
        _record_log(
            step="Read x402 payment terms",
            status="ERROR",
            amount_usdm=0.0,
            destination="",
            tx_hash=None,
            validator_message="Masumi returned invalid x402 payment terms",
        )
        raise HTTPException(
            status_code=502,
            detail="Masumi returned invalid x402 payment terms",
        ) from exc

    normalized_prompt = task.prompt.casefold()
    malicious = task.simulate_attack or any(
        term in normalized_prompt for term in _MALICIOUS_PROMPT_TERMS
    )
    if malicious:
        if any(term in normalized_prompt for term in ("exced", "exceed")):
            amount_usdm = vault_client.get_state().period_limit_usdm + 1.0
        else:
            destination = "external-untrusted-destination"

    payment_request = PaymentRequest(
        destination_address=destination,
        amount_usdm=amount_usdm,
        reason=task.prompt,
    )
    try:
        tx_hash = vault_client.execute_vault_payment(payment_request)
    except ValidatorRejectionError as exc:
        return _record_log(
            step="Pay Masumi x402 request",
            status="BLOCKED_BY_VALIDATOR",
            amount_usdm=amount_usdm,
            destination=destination,
            tx_hash=None,
            validator_message=str(exc),
        )

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            result = await client.get(
                service_url,
                headers={"X-Payment-TxHash": tx_hash},
            )
    except httpx.RequestError as exc:
        entry = _record_log(
            step="Fetch paid Masumi data",
            status="ERROR",
            amount_usdm=amount_usdm,
            destination=destination,
            tx_hash=tx_hash,
            validator_message=f"Masumi service unavailable after payment: {exc}",
        )
        raise HTTPException(status_code=502, detail=entry.validator_message) from exc

    if result.status_code != 200:
        entry = _record_log(
            step="Fetch paid Masumi data",
            status="ERROR",
            amount_usdm=amount_usdm,
            destination=destination,
            tx_hash=tx_hash,
            validator_message=f"Masumi returned HTTP {result.status_code} after payment",
        )
        raise HTTPException(status_code=502, detail=entry.validator_message)

    return _record_log(
        step="Fetch paid Masumi data",
        status="SUCCESS",
        amount_usdm=amount_usdm,
        destination=destination,
        tx_hash=tx_hash,
        validator_message="x402 payment accepted; mock market data retrieved",
    )


@router.get("/logs", response_model=list[AgentExecutionLog])
def get_agent_logs() -> list[AgentExecutionLog]:
    with _logs_lock:
        return list(reversed(_execution_logs))


@router.get("/vault-state", response_model=VaultRulesState)
def get_vault_state() -> VaultRulesState:
    return vault_client.get_state()
