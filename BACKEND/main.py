from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from BACKEND.routes.agent_routes import router as agent_router
from BACKEND.routes.mock_masumi_routes import router as mock_masumi_router
from BACKEND.routes.wallet_routes import router as wallet_router


app = FastAPI(title="AgentVault Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(wallet_router, prefix="/api")
app.include_router(agent_router, prefix="/api")
app.include_router(mock_masumi_router, prefix="/api")


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}