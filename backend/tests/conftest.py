import os
from pathlib import Path

import pytest
from dotenv import dotenv_values
from sqlalchemy import inspect, text
from sqlalchemy.engine import make_url

DEFAULT_TEST_DATABASE_NAME = "placement_automated_test_db"

ALLOWED_TEST_DATABASES = {
    "placement_automated_test_db",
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
from app.modules.training_config.seed import ensure_training_config_seed  # noqa: E402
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
        await ensure_training_config_seed(session)
        await session.commit()

    try:
        yield
    finally:
        await _reset_test_database()


@pytest.fixture
def register_approved_student():
    """Register and approve a complete student through the real API workflow."""

    async def _register(
        client,
        admin_headers,
        *,
        email: str,
        full_name: str,
        roll_number: str,
    ):
        registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "full_name": full_name,
                "role": "STUDENT",
                "password": "TestPassword123!",
                "organization_or_dept": "IITM BS DS",
                "student_profile": {
                    "roll_number": roll_number,
                    "program": "BS_DATA_SCIENCE",
                    "current_level": "DIPLOMA",
                    "degree_type": "STANDALONE",
                    "cgpa": "7.50",
                    "active_backlogs": 0,
                    "gender": "Not specified",
                    "personal_email": email,
                    "mobile_number": "9876543210",
                    "state": "Tamil Nadu",
                    "category": "GENERAL",
                    "is_working_professional": False,
                    "applying_track": "INTERNSHIP",
                    "target_domain": "DATA_SCIENCE",
                },
            },
        )
        assert registration.status_code == 201, registration.text

        user_id = registration.json()["user_id"]

        approval = await client.post(
            f"/api/v1/admin/registrations/{user_id}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert approval.status_code == 200, approval.text

        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": email,
                "password": "TestPassword123!",
                "role": "STUDENT",
            },
        )
        assert login.status_code == 200, login.text

        student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        workspace = await client.get(
            "/api/v1/students/me",
            headers=student_headers,
        )
        assert workspace.status_code == 200, workspace.text
        assert workspace.json().get("roll_number") == roll_number

        return {
            "user_id": user_id,
            "headers": student_headers,
            "roll_number": roll_number,
        }

    return _register
