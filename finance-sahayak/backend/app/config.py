"""
Finance-SAHAYAK · Configuration
Runs on PORT 8001 alongside SAHAYAK-AI (PORT 8000).
Shares Ollama (11434) and PostgreSQL (5434) — both are stateless/multi-client safe.
"""

from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # ── App ───────────────────────────────────────────────────
    app_name: str = "Finance-SAHAYAK"
    app_version: str = "2.0.0"
    app_env: str = "development"
    secret_key: str = "finance-sahayak-dev-secret-change-in-production"

    # ── Database — same Docker container as SAHAYAK-AI ───────
    # Finance-SAHAYAK creates its own tables (finance_* prefix).
    # It never writes to SAHAYAK-AI / HRMS tables.
    ihrms_host: str = "localhost"
    ihrms_port: int = 5434
    ihrms_db: str = "hrmis"
    ihrms_schema: str = "hrms"
    ihrms_user: str = "postgres"
    ihrms_password: str = "cdacsil"

    # If DATABASE_URL is set directly, use it as-is
    database_url: str = ""

    # ── Ollama — shared with SAHAYAK-AI, zero conflict ────────
    # Ollama is a stateless HTTP server; multiple clients are fine.
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    ollama_temperature: float = 0.1
    ollama_max_tokens: int = 2048

    # ── Server — PORT 8001 (SAHAYAK-AI keeps 8000) ───────────
    api_host: str = "0.0.0.0"
    api_port: int = 8001          # <-- changed from 8000

    # ── CORS — Finance-SAHAYAK frontend runs on 5174 ─────────
    cors_origins: str = "http://localhost:5174,http://localhost:5173,http://localhost:3000"

    # ── Organisation ──────────────────────────────────────────
    organisation: str = "CDAC"

    @property
    def db_url(self) -> str:
        """
        Use DATABASE_URL from .env if set,
        otherwise build from individual IHRMS_* variables.
        """
        if self.database_url:
            return self.database_url
        return (
            f"postgresql+asyncpg://{self.ihrms_user}:{self.ihrms_password}"
            f"@{self.ihrms_host}:{self.ihrms_port}/{self.ihrms_db}"
        )

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",")]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
