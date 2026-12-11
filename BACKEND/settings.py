from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
load_dotenv(PROJECT_ROOT / ".env")


class Settings(BaseSettings):
    cardano_network: str = "preprod"
    blockfrost_project_id: str = ""
    agent_mnemonic: str = ""
    vault_script_address: str = ""
    masumi_service_url: str = "http://localhost:8000/api/mock-masumi"
    llm_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
