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
    vault_script_address: str = (
        "addr_test1wqwhhmxr3tuazpchf2sdef8h88hjurh72d3zzdzh0d82tegpcnxcj"
    )
    vault_policy_id: str = "1d7becc38af9d107174aa0dca4f739ef2e0efe53622134577b4ea5e5"
    vault_token_name: str = (
        "3fd0e506d0eb016f2c1ea863c711fd61282f8b14bfb1d5fa47cca91c3c0bf001"
    )
    masumi_service_url: str = "http://127.0.0.1:8000/api/mock-masumi"
    # Where the mock Masumi service asks to be paid. Must be in the vault's
    # allow-list (the demo vault allows only this address), or the validator
    # rejects the payment.
    masumi_pay_to_address: str = (
        "addr_test1vrsx0ksr6lnrnzac9rjy8n56f4c45y2p7xertlf827t7xuskynnly"
    )
    # Prompt-injection demo: a valid preprod address that is NOT in the demo
    # vault's allow-list, and an amount inside its budget. The transaction is then
    # really built and it is the on-chain validator that rejects it (an invalid
    # address or an amount over budget would stop in this backend instead).
    attack_destination_address: str = (
        "addr_test1vrnrkc72yw0eurm7nx6gjkfrum4c8p4tp432eyxxl93e3tcswl98a"
    )
    attack_amount_ada: float = 5.0
    trp_url: str = "https://cardano-preprod.trp-m1.demeter.run"
    dmtr_api_key: str = ""
    koios_url: str = "https://preprod.koios.rest/api/v1"
    use_onchain_tx3: bool = True
    llm_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    frontend_origins: str = "https://vercel.app,http://localhost:3000,http://127.0.0.1:3000"
    # Global cap on POST /api/agent/execute across all callers (the web app
    # reaches the backend through its own proxy, so per-IP limits see few IPs).
    # Each real run spends from the vault and the Gemini quota. 0 disables it.
    execute_max_per_hour: int = 6

    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        env_ignore_empty=True,
        extra="ignore",
    )


settings = Settings()
