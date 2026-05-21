import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.routers import chat, finance, health
from app.routers.excel_agent import router as excel_router
from app.routers.policy_repo import router as policy_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("finance.main")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"Starting {settings.app_name} v{settings.app_version}")
    logger.info(f"DB: {settings.ihrms_host}:{settings.ihrms_port}/{settings.ihrms_db}")
    logger.info(f"Ollama: {settings.ollama_base_url} model={settings.ollama_model}")
    logger.info(f"API running on port {settings.api_port}  (SAHAYAK-AI stays on 8000)")
    await init_db()
    yield
    logger.info("Finance-SAHAYAK shutting down")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Agentic AI backend for Government Finance · GFR 2017 · CGHS · GeM · 7th CPC",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(chat.router)
app.include_router(finance.router)
app.include_router(excel_router)
app.include_router(policy_router)


# ── Entry point ───────────────────────────────────────────────────
# Reads API_PORT from .env (default 8001) so you never have to
# hard-code the port in the uvicorn command.
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.api_host,
        port=settings.api_port,   # picks up API_PORT=8001 from .env
        reload=True,
    )
