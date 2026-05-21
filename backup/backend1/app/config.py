"""
Finance-SAHAYAK · Configuration
Reads from .env file — all settings in one place.
"""

from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # App
    app_name: str = "Finance-SAHAYAK"
    app_version: str = "2.0.0"
    app_env: str = "development"
    secret_key: str = "change-me-in-production"

    # Database
    db_host: str = "localhost"
    db_port: int = 5434
    db_name: str = "finance_sahayak"
    db_user: str = "finance_user"
    db_password: str = "finance_pass"

    # Ollama
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    ollama_temperature: float = 0.1
    ollama_max_tokens: int = 2048

    # CORS
    cors_origins: str = "http://localhost:5173,http://localhost:3000"

    # Finance
    organisation: str = "CDAC"

    @property
    def database_url(self) -> str:
        return (
            f"postgresql+asyncpg://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    @property
    def database_url_sync(self) -> str:
        """Sync URL for migrations / schema creation."""
        return (
            f"postgresql+psycopg2://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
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
