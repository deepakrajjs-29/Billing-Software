from collections.abc import Generator
import logging
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def get_engine() -> Engine | None:
    """Create or return the cached SQLAlchemy engine if DATABASE_URL is configured."""
    global _engine, _session_factory
    settings = get_settings()
    if not settings.database_url:
        return None

    if _engine is None:
        _engine = create_engine(
            settings.database_url,
            pool_pre_ping=True,
        )
        _session_factory = sessionmaker(
            bind=_engine,
            autoflush=False,
            autocommit=False,
        )
    return _engine


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a database session and ensures cleanup."""
    if _session_factory is None:
        get_engine()
    if _session_factory is None:
        raise RuntimeError("DATABASE_URL is not configured.")

    db = _session_factory()
    try:
        yield db
    finally:
        db.close()


def check_database_connection() -> dict[str, object]:
    """Check whether DATABASE_URL is configured and reachable."""
    settings = get_settings()
    if not settings.database_url:
        return {
            "configured": False,
            "connected": False,
            "detail": "DATABASE_URL is not set",
        }

    engine = get_engine()
    if engine is None:
        return {
            "configured": False,
            "connected": False,
            "detail": "Database engine unavailable",
        }

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "configured": True,
            "connected": True,
        }
    except SQLAlchemyError as exc:
        logger.warning("Database health check failed: %s", exc)
        return {
            "configured": True,
            "connected": False,
            "detail": "Database connection failed",
        }
