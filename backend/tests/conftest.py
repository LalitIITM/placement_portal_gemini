import os
from pathlib import Path

import pytest
from dotenv import dotenv_values
from sqlalchemy import inspect, text
from sqlalchemy.engine import make_url

DEFAULT_TEST_DATABASE_NAME = "placement_pytest_isolated_db"

# Only dedicated, disposable automated-test databases are permitted.
ALLOWED_TEST_DATABASES = {
    "placement_pytest_isolated_db",
    "placement_test_db",
}

BACKEND_DIR = Path(__file__).resolve().parents[1]
ENV_FILE = BACKEND_DIR / ".env"

TEST_DATABASE_NAME = os.environ.get(
    "TEST_DATABASE_NAME",
    DEFAULT_TEST_DATABASE_NAME,
).strip()

if TEST_DATABASE_NAME not in ALLOWED_TEST_DATABASES:
    raise RuntimeError(f"Refusing to run tests against unapproved database: {TEST_DATABASE_NAME!r}")

env_values = dotenv_values(ENV_FILE)
source_database_url = os.environ.get("DATABASE_URL") or env_values.get("DATABASE_URL")

if not source_database_url:
    raise RuntimeError("DATABASE_URL is missing. Cannot configure the isolated test database.")

source_url = make_url(source_database_url)

if not source_url.database:
    raise RuntimeError("DATABASE_URL does not specify a database name.")

test_url = source_url.set(database=TEST_DATABASE_NAME)

if test_url.database != TEST_DATABASE_NAME:
    raise RuntimeError("Unexpected test database name.")

# Set before importing application modules or creating database engines.
os.environ["DATABASE_URL"] = test_url.render_as_string(hide_password=False)
os.environ["ENVIRONMENT"] = "test"

resolved_url = make_url(os.environ["DATABASE_URL"])

if resolved_url.database not in ALLOWED_TEST_DATABASES:
    raise RuntimeError("TEST DATABASE SAFETY CHECK FAILED.")

# Application imports happen only after DATABASE_URL is safely configured.
from app.modules.iam.seed import ensure_base_seed  # noqa: E402
from app.shared.database import AsyncSessionLocal, engine  # noqa: E402


async def _reset_test_database():
    """Clear application data without dropping the migrated schema."""

    def build_truncate_statement(sync_connection):
        table_names = inspect(sync_connection).get_table_names(schema="public")

        # Preserve Alembic's migration history.
        table_names = [name for name in table_names if name != "alembic_version"]

        if not table_names:
            return None

        preparer = sync_connection.dialect.identifier_preparer
        quoted_tables = ", ".join(preparer.quote(name) for name in table_names)

        return f"TRUNCATE TABLE {quoted_tables} RESTART IDENTITY CASCADE"

    async with engine.begin() as connection:
        statement = await connection.run_sync(build_truncate_statement)

        if statement:
            await connection.execute(text(statement))


@pytest.fixture
async def isolated_test_database():
    """Provide clean, seeded data for one database integration test."""

    actual_database = make_url(str(engine.url)).database

    if actual_database not in ALLOWED_TEST_DATABASES:
        raise RuntimeError(f"Refusing database cleanup against {actual_database!r}")

    await _reset_test_database()

    async with AsyncSessionLocal() as session:
        await ensure_base_seed(session)
        await session.commit()

    try:
        yield
    finally:
        await _reset_test_database()
