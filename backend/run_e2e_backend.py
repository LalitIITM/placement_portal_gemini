"""Start the E2E backend against an explicitly approved test database."""

import os
from pathlib import Path

import uvicorn
from dotenv import dotenv_values
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parent
ENV_FILE = BACKEND_DIR / ".env"

LOCAL_SOURCE_DATABASE = "placement_db"
LOCAL_E2E_DATABASE = "placement_automated_test_db"
CI_DATABASE = "placement_test_db"

IS_CI = os.environ.get("GITHUB_ACTIONS", "").lower() == "true"

if IS_CI:
    source_database_url = os.environ.get("DATABASE_URL")

    if not source_database_url:
        raise RuntimeError("CI DATABASE_URL is missing.")

    source_url = make_url(source_database_url)

    if source_url.database != CI_DATABASE:
        raise RuntimeError(
            f"Unexpected CI database {source_url.database!r}; expected {CI_DATABASE!r}. Refusing to start."
        )

    e2e_url = source_url
    target_database = CI_DATABASE

else:
    if not ENV_FILE.is_file():
        raise RuntimeError(f"Backend environment file not found: {ENV_FILE}")

    env_values = dotenv_values(ENV_FILE)
    source_database_url = env_values.get("DATABASE_URL")

    if not source_database_url:
        raise RuntimeError("DATABASE_URL is missing from backend/.env")

    source_url = make_url(source_database_url)

    if source_url.database != LOCAL_SOURCE_DATABASE:
        raise RuntimeError(
            f"Unexpected source database {source_url.database!r}; "
            f"expected {LOCAL_SOURCE_DATABASE!r}. Refusing to start."
        )

    e2e_url = source_url.set(database=LOCAL_E2E_DATABASE)
    target_database = LOCAL_E2E_DATABASE

resolved_url = e2e_url.render_as_string(hide_password=False)

if make_url(resolved_url).database != target_database:
    raise RuntimeError("E2E database safety check failed.")

os.environ["DATABASE_URL"] = resolved_url
os.environ["ENVIRONMENT"] = "test"

print(f"Starting E2E backend against database: {target_database}", flush=True)

uvicorn.run(
    "app.main:app",
    host="127.0.0.1",
    port=int(
        os.environ.get(
            "E2E_BACKEND_PORT",
            "8010" if IS_CI else "8001",
        )
    ),
)
