from typing import Literal, Optional

from pydantic import BaseModel, Field


class AgentWalletInfo(BaseModel):
    address: str
    pub_key_hash: str
    network: str


class VaultRulesState(BaseModel):
    period_limit_usdm: float
    spent_in_period_usdm: float
    whitelisted_destinations: list[str]
    is_revoked: bool


class PaymentRequest(BaseModel):
    destination_address: str
    amount_usdm: float = Field(gt=0)
    reason: str


class AgentTaskRequest(BaseModel):
    prompt: str
    simulate_attack: bool = False


class AgentExecutionLog(BaseModel):
    id: str
    step: str
    status: Literal["SUCCESS", "BLOCKED_BY_VALIDATOR", "ERROR"]
    amount_usdm: float
    destination: str
    tx_hash: Optional[str]
    validator_message: str
    timestamp: str
