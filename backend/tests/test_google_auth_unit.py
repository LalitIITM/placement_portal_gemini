from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.core.config import settings
from app.modules.iam import router as iam_router
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.iam.router import GoogleLoginRequest


@pytest.fixture
def google_settings(monkeypatch):
    monkeypatch.setattr(
        settings,
        "GOOGLE_CLIENT_ID",
        "test-client-id.apps.googleusercontent.com",
    )


def test_google_verifier_accepts_valid_verified_token(monkeypatch, google_settings):
    expected_claims = {
        "iss": "https://accounts.google.com",
        "aud": "test-client-id.apps.googleusercontent.com",
        "email": "student@ds.study.iitm.ac.in",
        "email_verified": True,
        "sub": "google-user-123",
    }

    monkeypatch.setattr(
        iam_router.id_token,
        "verify_oauth2_token",
        lambda *args, **kwargs: expected_claims,
    )

    claims = iam_router.verify_google_credential("mock-valid-token")

    assert claims["sub"] == "google-user-123"
    assert claims["email_verified"] is True


def test_google_verifier_rejects_unverified_email(monkeypatch, google_settings):
    claims = {
        "iss": "https://accounts.google.com",
        "email": "student@ds.study.iitm.ac.in",
        "email_verified": False,
        "sub": "google-user-123",
    }

    monkeypatch.setattr(
        iam_router.id_token,
        "verify_oauth2_token",
        lambda *args, **kwargs: claims,
    )

    with pytest.raises(HTTPException) as exc:
        iam_router.verify_google_credential("mock-token")

    assert exc.value.status_code == 403


def test_google_verifier_rejects_invalid_issuer(monkeypatch, google_settings):
    claims = {
        "iss": "https://malicious.example.com",
        "email": "student@ds.study.iitm.ac.in",
        "email_verified": True,
        "sub": "google-user-123",
    }

    monkeypatch.setattr(
        iam_router.id_token,
        "verify_oauth2_token",
        lambda *args, **kwargs: claims,
    )

    with pytest.raises(HTTPException) as exc:
        iam_router.verify_google_credential("mock-token")

    assert exc.value.status_code == 401


def test_google_verifier_rejects_invalid_credential(monkeypatch, google_settings):
    def reject_token(*args, **kwargs):
        raise ValueError("Invalid token")

    monkeypatch.setattr(
        iam_router.id_token,
        "verify_oauth2_token",
        reject_token,
    )

    with pytest.raises(HTTPException) as exc:
        iam_router.verify_google_credential("invalid-token")

    assert exc.value.status_code == 401


def test_google_verifier_requires_client_id(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")

    with pytest.raises(HTTPException) as exc:
        iam_router.verify_google_credential("mock-token")

    assert exc.value.status_code == 503


def make_request():
    return Request(
        {
            "type": "http",
            "method": "POST",
            "scheme": "http",
            "path": "/api/v1/auth/google",
            "query_string": b"",
            "headers": [(b"user-agent", b"pytest")],
            "client": ("127.0.0.1", 1234),
            "server": ("test", 80),
        }
    )


def mock_result(value):
    result = MagicMock()
    result.scalar_one_or_none.return_value = value
    return result


@pytest.mark.asyncio
async def test_google_endpoint_creates_pending_student(monkeypatch):
    claims = {
        "sub": "google-unit-new-001",
        "email": "25f3001234@ds.study.iitm.ac.in",
        "email_verified": True,
        "name": "New Google Student",
        "picture": "https://example.com/avatar.png",
    }

    student_role = Role(
        name=RoleName.STUDENT,
        description="Student role",
    )

    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            mock_result(None),
            mock_result(None),
            mock_result(student_role),
            mock_result(None),
            mock_result(None),
        ]
    )
    db.flush = AsyncMock()

    added_objects = []

    def add_object(obj):
        added_objects.append(obj)
        if isinstance(obj, User) and obj.id is None:
            obj.id = __import__("uuid").uuid4()

    db.add.side_effect = add_object

    monkeypatch.setattr(
        iam_router,
        "verify_google_credential",
        lambda credential: claims,
    )
    monkeypatch.setattr(
        iam_router,
        "record_audit_event",
        AsyncMock(),
    )

    response = await iam_router.google_login(
        GoogleLoginRequest(credential="mock-google-token-123456789"),
        make_request(),
        db,
    )

    assert response.approval_status == "PENDING"
    assert response.email == claims["email"]
    assert response.full_name == claims["name"]

    assert not hasattr(response, "access_token")

    created_user = next(obj for obj in added_objects if isinstance(obj, User))
    assert created_user.google_sub == claims["sub"]
    assert created_user.is_active is False
    assert created_user.password_hash is None
    assert created_user.approval_status == "PENDING"


@pytest.mark.asyncio
async def test_google_endpoint_allows_approved_student(monkeypatch):
    claims = {
        "sub": "google-unit-approved-001",
        "email": "25f3001235@ds.study.iitm.ac.in",
        "email_verified": True,
        "name": "Approved Google Student",
    }

    student_role = Role(
        name=RoleName.STUDENT,
        description="Student role",
    )

    user = User(
        email=claims["email"],
        full_name=claims["name"],
        google_sub=claims["sub"],
        password_hash=None,
        is_active=True,
        approval_status="APPROVED",
    )
    user.user_roles = [UserRole(role=student_role, is_primary=True)]

    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            mock_result(user),
            mock_result(None),
            mock_result(None),
        ]
    )
    db.flush = AsyncMock()

    monkeypatch.setattr(
        iam_router,
        "verify_google_credential",
        lambda credential: claims,
    )
    monkeypatch.setattr(
        iam_router,
        "register_sliding_session",
        AsyncMock(),
    )
    monkeypatch.setattr(
        iam_router,
        "create_session_token",
        lambda *args: "mock-access-token",
    )
    monkeypatch.setattr(
        iam_router,
        "record_audit_event",
        AsyncMock(),
    )
    monkeypatch.setattr(db, "add", MagicMock())

    response = await iam_router.google_login(
        GoogleLoginRequest(credential="mock-google-token-123456789"),
        make_request(),
        db,
    )

    assert response.access_token == "mock-access-token"
    assert response.active_role == RoleName.STUDENT
    assert response.email == claims["email"]
    assert RoleName.STUDENT in response.available_roles
