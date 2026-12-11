import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Also allow `uvicorn main:app` when the working directory is BACKEND/.
project_root = str(Path(__file__).resolve().parent.parent)
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from BACKEND.routes.agent_routes import router as agent_router
from BACKEND.routes.mock_masumi_routes import router as mock_masumi_router
from BACKEND.routes.trp_routes import router as trp_router
from BACKEND.routes.wallet_routes import router as wallet_router
from BACKEND.settings import settings


app = FastAPI(title="AgentVault Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.frontend_origins.split(",")
        if origin.strip()
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(wallet_router, prefix="/api")
app.include_router(agent_router, prefix="/api")
app.include_router(mock_masumi_router, prefix="/api")
app.include_router(trp_router, prefix="/api")


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/")
def root() -> dict[str, str]:
    return {
        "service": "AgentVault API",
        "network": "Cardano Preprod",
        "docs": "/docs",
        "health": "/health",
    }
