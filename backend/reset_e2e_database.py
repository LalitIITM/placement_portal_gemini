"""Reset only the dedicated Playwright E2E database and restore baseline seeds."""

import asyncio
import os
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy import inspect, text
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parent
ENV_FILE = BACKEND_DIR / ".env"

LOCAL_SOURCE_DATABASE = "placement_db"
LOCAL_E2E_DATABASE = "placement_automated_test_db"
CI_DATABASE = "placement_test_db"

IS_CI = os.environ.get("GITHUB_ACTIONS", "").lower() == "true"

if IS_CI:
    source_url = os.environ.get("DATABASE_URL")

    if not source_url:
        raise RuntimeError("CI DATABASE_URL is missing.")

    parsed_source_url = make_url(source_url)

    if parsed_source_url.database != CI_DATABASE:
        raise RuntimeError(f"Unexpected CI database {parsed_source_url.database!r}. Refusing E2E cleanup.")

    target_url = parsed_source_url
    TARGET_DATABASE = CI_DATABASE

else:
    env_values = dotenv_values(ENV_FILE)
    source_url = env_values.get("DATABASE_URL")

    if not source_url:
        raise RuntimeError("DATABASE_URL missing from backend/.env")

    parsed_source_url = make_url(source_url)

    if parsed_source_url.database != LOCAL_SOURCE_DATABASE:
        raise RuntimeError(
            f"Unexpected source database {parsed_source_url.database!r}. Refusing E2E cleanup."
        )

    target_url = parsed_source_url.set(database=LOCAL_E2E_DATABASE)
    TARGET_DATABASE = LOCAL_E2E_DATABASE

if make_url(target_url.render_as_string(hide_password=False)).database != TARGET_DATABASE:
    raise RuntimeError("E2E cleanup database safety check failed.")

os.environ["DATABASE_URL"] = target_url.render_as_string(hide_password=False)
os.environ["ENVIRONMENT"] = "test"

# Import application models and seed functions only after setting DATABASE_URL.
import app.main  # noqa: E402, F401
from app.modules.iam.seed import ensure_base_seed  # noqa: E402
from app.modules.recruitment.seed import ensure_recruitment_seed  # noqa: E402
from app.modules.training.seed import ensure_training_seed  # noqa: E402
from app.modules.training_config.seed import ensure_training_config_seed  # noqa: E402
from app.modules.activities.seed import ensure_activity_catalogue_seed  # noqa: E402
from app.shared.database import AsyncSessionLocal, engine  # noqa: E402


async def reset_database() -> None:
    actual_database = make_url(str(engine.url)).database

    if actual_database != TARGET_DATABASE:
        raise RuntimeError(
            f"SAFETY CHECK FAILED: connected to {actual_database!r}, expected {TARGET_DATABASE!r}."
        )

    print(f"Resetting database: {TARGET_DATABASE}", flush=True)

    def build_truncate_statement(connection):
        table_names = inspect(connection).get_table_names(schema="public")
        table_names = [name for name in table_names if name != "alembic_version"]

        if not table_names:
            raise RuntimeError("No application tables found; refusing cleanup.")

        preparer = connection.dialect.identifier_preparer
        quoted_tables = ", ".join(preparer.quote(name) for name in table_names)

        return f"TRUNCATE TABLE {quoted_tables} RESTART IDENTITY CASCADE"

    async with engine.begin() as connection:
        statement = await connection.run_sync(build_truncate_statement)
        await connection.execute(text(statement))

    async with AsyncSessionLocal() as session:
        await ensure_base_seed(session)
        await ensure_training_seed(session)
        await ensure_training_config_seed(session)
        await ensure_recruitment_seed(session)
        await ensure_activity_catalogue_seed(session)
        await session.commit()

    print("E2E database reset and baseline seeds restored.", flush=True)
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(reset_database())
