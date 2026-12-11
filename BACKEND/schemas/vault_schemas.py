from typing import Literal, Optional

from pydantic import BaseModel, Field


class AgentWalletInfo(BaseModel):
    address: str
    pub_key_hash: str
    network: str


class VaultRulesState(BaseModel):
    period_limit_ada: float
    spent_in_period_ada: float
    max_fee_ada: float = 2.0
    whitelisted_destinations: list[str]
    is_revoked: bool


class PaymentRequest(BaseModel):
    destination_address: str
    amount_ada: float = Field(gt=0)
    reason: str


class AgentTaskRequest(BaseModel):
    prompt: str
    use_real_llm: bool = True
    simulate_attack: bool = False


class AgentExecutionLog(BaseModel):
    id: str
    step: str
    status: Literal["SUCCESS", "BLOCKED_BY_VALIDATOR", "ERROR"]
    amount_ada: float
    destination: str
    tx_hash: Optional[str]
    validator_message: str
    timestamp: str


class AgentTaskResponse(BaseModel):
    agent_response: str
    logs: list[AgentExecutionLog]
