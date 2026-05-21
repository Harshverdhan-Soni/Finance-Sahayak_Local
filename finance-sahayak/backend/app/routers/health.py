"""
Finance-SAHAYAK · Health Check Router
Used by the frontend to show live DB / LLM status indicators.
"""

from fastapi import APIRouter
from app.database import check_db_connection
from app.ollama_client import check_ollama_health
from app.config import get_settings

router = APIRouter(tags=["health"])
settings = get_settings()


@router.get("/")
async def root():
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "status": "running",
        "organisation": settings.organisation,
    }


@router.get("/health")
async def health():
    db_ok     = await check_db_connection()
    ollama_ok = await check_ollama_health()
    return {
        "status":    "healthy" if db_ok and ollama_ok else "degraded",
        "database":  db_ok,
        "ollama":    ollama_ok,
        "model":     settings.ollama_model,
        "app":       settings.app_name,
        "version":   settings.app_version,
    }
