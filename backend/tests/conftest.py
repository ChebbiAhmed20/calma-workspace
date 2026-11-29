"""Tests run on a real local MySQL 8 database, rebuilt from database/schema.sql.

Setup: create an empty `calma_test` database and set TEST_DATABASE_URL in backend/.env.
"""

import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import Engine, create_engine, make_url, text
from sqlalchemy.orm import Session

BACKEND_DIR = Path(__file__).resolve().parent.parent
SCHEMA_SQL = BACKEND_DIR.parent / "database" / "schema.sql"


class _TestEnv(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")
    test_database_url: str | None = None


TEST_DATABASE_URL = _TestEnv().test_database_url
if not TEST_DATABASE_URL:
    pytest.exit("TEST_DATABASE_URL is not set (see backend/.env.example).", returncode=1)
TEST_DATABASE = make_url(TEST_DATABASE_URL).database or ""
if not TEST_DATABASE.endswith("_test"):
    # Guard: the schema script drops the database, so never point it at real data.
    pytest.exit(f"Refusing to use database '{TEST_DATABASE}': name must end in _test.", 1)

# The app builds its engine from DATABASE_URL at import time, so set it before importing app.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL


def _schema_statements() -> list[str]:
    # shortcut: naive split on ";" works while schema.sql has no ";" inside strings or comments.
    script = SCHEMA_SQL.read_text(encoding="utf-8").replace("calma_workspace", TEST_DATABASE)
    return [s.strip() for s in script.split(";") if s.strip()]


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    """Rebuild the test database from the real deliverable once per test run."""
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    with engine.connect() as connection:
        for statement in _schema_statements():
            connection.execute(text(statement))
    engine.dispose()  # the database was dropped and recreated: drop stale connections
    yield engine
    engine.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    """Each test runs in a transaction that is rolled back; app commits become savepoints."""
    with engine.connect() as connection:
        transaction = connection.begin()
        session = Session(bind=connection, join_transaction_mode="create_savepoint")
        try:
            yield session
        finally:
            session.close()
            transaction.rollback()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    from app.database import get_db
    from app.main import app

    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
