"""
Finance-SAHAYAK · Database Layer
Async SQLAlchemy engine — connects to the same PostgreSQL
instance as SAHAYAK-AI using shared .env credentials.
"""

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import text
from typing import AsyncGenerator
import logging

from app.config import get_settings

logger = logging.getLogger("finance.db")
settings = get_settings()


# ── Engine ────────────────────────────────────────────────────
engine = create_async_engine(
    settings.db_url,          # reads DATABASE_URL or builds from IHRMS_* vars
    echo=False,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    pool_recycle=3600,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


# ── Base model ────────────────────────────────────────────────
class Base(DeclarativeBase):
    pass


# ── Dependency injected into every route ─────────────────────
async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


# ── Health check ──────────────────────────────────────────────
async def check_db_connection() -> bool:
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return True
    except Exception as e:
        logger.warning(f"DB connection failed: {e}")
        return False


# ── Create Finance-SAHAYAK tables ─────────────────────────────
async def init_db():
    """
    Creates Finance-SAHAYAK tables in the existing hrmis database.
    Safe to run multiple times — uses CREATE TABLE IF NOT EXISTS.
    Does NOT touch any existing SAHAYAK-AI / HRMS tables.
    """
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        logger.info(
            f"Finance-SAHAYAK tables ready in "
            f"{settings.ihrms_db} @ {settings.ihrms_host}:{settings.ihrms_port}"
        )
    except Exception as e:
        logger.warning(f"DB init skipped (will use sample data): {e}")
