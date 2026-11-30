from collections.abc import Generator
import os

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401 - ensure all models are registered
from app.api.routes.dashboard import get_optional_db
from app.core.config import get_settings
from app.core.database import Base, get_db
from app.main import app


def _build_safe_test_url() -> str:
    raw_url = os.getenv("TEST_DATABASE_URL") or get_settings().database_url
    if not raw_url:
        raise RuntimeError("DATABASE_URL or TEST_DATABASE_URL must be configured for tests.")

    url = make_url(raw_url)
    db_name = url.database or ""
    if db_name == "billingg" or not db_name.endswith("_test"):
        url = url.set(database="billingg_test")

    if url.database == "billingg" or not (url.database or "").endswith("_test"):
        raise RuntimeError(f"Refusing to run tests against non-test database: {url.database}")

    return url.render_as_string(hide_password=False)


def _ensure_test_database_exists(test_url_str: str) -> None:
    test_url = make_url(test_url_str)
    target_db = test_url.database
    admin_url = test_url.set(database="postgres")

    admin_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    try:
        with admin_engine.connect() as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": target_db},
            ).scalar()
            if not exists:
                conn.execute(text(f'CREATE DATABASE "{target_db}"'))
    finally:
        admin_engine.dispose()


TEST_DATABASE_URL = _build_safe_test_url()
_ensure_test_database_exists(TEST_DATABASE_URL)

test_engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)


@pytest.fixture(scope="session", autouse=True)
def setup_test_schema() -> Generator[None, None, None]:
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    connection = test_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_optional_db] = _override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
