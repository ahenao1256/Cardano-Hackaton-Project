from fastapi import APIRouter

from BACKEND.models.cardano_wallet import agent_wallet_info
from BACKEND.schemas.vault_schemas import AgentWalletInfo


router = APIRouter(prefix="/wallet", tags=["wallet"])


@router.get("/agent-info", response_model=AgentWalletInfo)
def get_agent_wallet_info() -> AgentWalletInfo:
    return agent_wallet_info
