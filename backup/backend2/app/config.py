"""
Finance-SAHAYAK · Configuration
Reads the SAME .env file as SAHAYAK-AI — no duplicate config needed.
Just copy or symlink your existing .env into this backend folder.
"""

from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # ── App ───────────────────────────────────────────────────
    app_name: str = "Finance-SAHAYAK"
    app_version: str = "2.0.0"
    app_env: str = "development"
    secret_key: str = "sahayak-dev-secret-change-in-production"

    # ── Database — same variable names as SAHAYAK-AI .env ────
    # Reads: IHRMS_HOST, IHRMS_PORT, IHRMS_DB, IHRMS_USER, IHRMS_PASSWORD
    ihrms_host: str = "localhost"
    ihrms_port: int = 5434
    ihrms_db: str = "hrmis"
    ihrms_schema: str = "hrms"
    ihrms_user: str = "postgres"
    ihrms_password: str = "cdacsil"

    # If DATABASE_URL is set directly, use it as-is
    database_url: str = ""

    # ── Ollama — same as SAHAYAK-AI ───────────────────────────
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    ollama_temperature: float = 0.1
    ollama_max_tokens: int = 2048

    # ── Server ────────────────────────────────────────────────
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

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
        extra = "ignore"          # ignores any extra vars in .env (AUDIT_DB_PATH etc.)


@lru_cache()
def get_settings() -> Settings:
    return Settings()
