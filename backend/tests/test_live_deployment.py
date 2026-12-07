import os
import uuid
import httpx
import pytest

RUN_LIVE_DEPLOYMENT_TESTS = os.getenv("RUN_LIVE_DEPLOYMENT_TESTS") == "1"
BACKEND_URL = os.getenv("LIVE_BACKEND_URL", "").rstrip("/")
FRONTEND_URL = os.getenv("LIVE_FRONTEND_URL", "").rstrip("/")
TEST_ADMIN_EMAIL = os.getenv("TEST_ADMIN_EMAIL", "").strip()
TEST_ADMIN_PASSWORD = os.getenv("TEST_ADMIN_PASSWORD", "")

if RUN_LIVE_DEPLOYMENT_TESTS and (not BACKEND_URL or not FRONTEND_URL):
    raise RuntimeError(
        "Set LIVE_BACKEND_URL and LIVE_FRONTEND_URL when RUN_LIVE_DEPLOYMENT_TESTS=1."
    )

pytestmark = pytest.mark.skipif(
    not RUN_LIVE_DEPLOYMENT_TESTS,
    reason=(
        "Set RUN_LIVE_DEPLOYMENT_TESTS=1, LIVE_BACKEND_URL, and LIVE_FRONTEND_URL "
        "to run against an authorized test environment."
    ),
)

@pytest.fixture(scope="module")
def client():
    with httpx.Client(base_url=BACKEND_URL, timeout=20.0) as c:
        yield c


def test_health_and_openapi_reachable(client: httpx.Client):
    """Verify FastAPI is live on Vercel, healthy, and serves OpenAPI schema."""
    health = client.get("/health")
    assert health.status_code == 200

    schema_res = client.get("/openapi.json")
    assert schema_res.status_code == 200
    assert "/api/v1/auth/sso-login" in schema_res.json().get("paths", {})


def test_cors_preflight_allows_vercel_frontend(client: httpx.Client):
    """Verify ALLOWED_ORIGINS permits requests from your Vercel frontend."""
    res = client.options(
        "/api/v1/auth/sso-login",
        headers={
            "Origin": FRONTEND_URL,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization",
        },
    )
    assert res.status_code in (200, 204)
    allow_origin = res.headers.get("access-control-allow-origin", "")
    assert allow_origin in (FRONTEND_URL, "*")


def test_unauthenticated_protected_routes_rejected(client: httpx.Client):
    """Verify JWT auth guard rejects unauthenticated access to protected endpoints."""
    for path in ("/api/v1/auth/me", "/api/v1/students/me", "/api/v1/audit-logs"):
        res = client.get(path)
        assert res.status_code in (401, 403), f"Expected 401/403 on {path}, got {res.status_code}"


def test_register_persists_in_neon(client: httpx.Client):
    """Writes and removes a pending student in an authorized test environment."""
    if not TEST_ADMIN_EMAIL or not TEST_ADMIN_PASSWORD:
        pytest.skip("Set TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD to clean up the test account.")

    admin_login = client.post(
        "/api/v1/auth/sso-login",
        json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD, "role": "ADMIN"},
    )
    assert admin_login.status_code == 200, f"Test Admin login failed: {admin_login.text}"
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    schema = client.get("/openapi.json").json()
    reg_schema = schema["components"]["schemas"].get("RegisterRequest", {})
    required_fields = reg_schema.get("required", [])

    unique_id = uuid.uuid4().hex[:8]
    test_email = f"smoketest_{unique_id}@ds.study.iitm.ac.in"
    payload = {
        "email": test_email,
        "password": f"TestPass_{unique_id}!9",
        "full_name": "Smoke Test Student",
        "name": "Smoke Test Student",
        "role": "STUDENT",
    }
    allowed_props = reg_schema.get("properties", {}).keys()
    filtered_payload = {k: v for k, v in payload.items() if k in allowed_props}

    assert set(required_fields).issubset(filtered_payload.keys()), (
        f"Missing required RegisterRequest fields: {set(required_fields) - set(filtered_payload.keys())}"
    )

    user_id = None
    try:
        res = client.post("/api/v1/auth/register", json=filtered_payload)
        assert res.status_code in (200, 201), f"Register failed ({res.status_code}): {res.text}"
        user_id = res.json().get("user_id")
        assert user_id, "Registration response did not contain user_id for cleanup."
    finally:
        if not user_id:
            pending = client.get("/api/v1/admin/registrations", headers=admin_headers)
            assert pending.status_code == 200, (
                f"Could not locate test account for cleanup ({pending.status_code}): {pending.text}"
            )
            registrations = pending.json()
            user_id = next(
                (
                    registration.get("user_id")
                    for registration in registrations
                    if registration.get("email", "").lower() == test_email.lower()
                ),
                None,
            )
        if user_id:
            deleted = client.delete(f"/api/v1/admin/users/{user_id}", headers=admin_headers)
            assert deleted.status_code == 200, (
                f"Test account cleanup failed ({deleted.status_code}): {deleted.text}"
            )