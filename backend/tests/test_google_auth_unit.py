from types import SimpleNamespace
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

    assert response.approval_status == "PROFILE_REQUIRED"
    assert response.email == claims["email"]
    assert response.full_name == claims["name"]

    assert not hasattr(response, "access_token")

    created_user = next(obj for obj in added_objects if isinstance(obj, User))
    assert created_user.google_sub == claims["sub"]
    assert created_user.is_active is False
    assert created_user.password_hash is None
    assert created_user.approval_status == ""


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
    complete_student = SimpleNamespace(
        roll_number="25F3001235",
        program="BS_DATA_SCIENCE",
        degree_type="STANDALONE",
        current_level="FOUNDATION",
        cgpa=8.5,
        active_backlogs=0,
        applying_track="FULL_TIME",
        target_domain="DATA_SCIENCE",
        profile=SimpleNamespace(
            gender="Male",
            personal_email="student.personal@example.com",
            phone="9876543210",
            state="Maharashtra",
            category="GENERAL",
        ),
    )
    db = MagicMock()

    db.execute = AsyncMock(
        side_effect=[
            mock_result(user),
            mock_result(complete_student),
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


@pytest.mark.asyncio
async def test_google_profile_completion_submits_pending_student_without_session(
    monkeypatch,
):
    claims = {
        "sub": "google-unit-pending-001",
        "email": "25f3001236@ds.study.iitm.ac.in",
        "email_verified": True,
        "name": "Pending Google Student",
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
        is_active=False,
        approval_status="PENDING",
    )
    user.id = __import__("uuid").uuid4()
    user.user_roles = [UserRole(role=student_role, is_primary=True)]

    complete_student = SimpleNamespace(
        id=__import__("uuid").uuid4(),
        roll_number="25F3001236",
        program="BS",
        degree_type="STANDALONE",
        current_level="FOUNDATION",
        cgpa=8.5,
        active_backlogs=0,
        applying_track="FULL_TIME",
        target_domain="DATA_SCIENCE",
        profile=SimpleNamespace(
            gender="Male",
            personal_email="student.personal@example.com",
            phone="9876543210",
            state="Maharashtra",
            category="GENERAL",
        ),
    )

    db = MagicMock()
    db.execute = AsyncMock(return_value=mock_result(user))
    db.flush = AsyncMock()

    ensure_student = AsyncMock(return_value=complete_student)
    audit_event = AsyncMock()
    register_session = AsyncMock()
    create_token = MagicMock(return_value="unexpected-token")

    monkeypatch.setattr(
        iam_router,
        "verify_google_credential",
        lambda credential: claims,
    )
    monkeypatch.setattr(iam_router, "_ensure_student_record", ensure_student)
    monkeypatch.setattr(iam_router, "record_audit_event", audit_event)
    monkeypatch.setattr(
        iam_router,
        "register_sliding_session",
        register_session,
    )
    monkeypatch.setattr(
        iam_router,
        "create_session_token",
        create_token,
    )

    profile = iam_router.StudentSignupProfileIn(
        roll_number="25F3001236",
        program="BS_DATA_SCIENCE",
        current_level="FOUNDATION",
        degree_type="STANDALONE",
        cgpa=8.5,
        active_backlogs=0,
        gender="Male",
        personal_email="student.personal@example.com",
        mobile_number="9876543210",
        state="Maharashtra",
        category="GENERAL",
        applying_track="FULL_TIME",
        target_domain="DATA_SCIENCE",
    )

    payload = iam_router.GoogleProfileCompletionRequest(
        credential="mock-google-token-123456789",
        student_profile=profile,
    )

    response = await iam_router.complete_google_student_profile(
        payload,
        make_request(),
        db,
    )

    assert response.approval_status == "PENDING"
    assert response.email == claims["email"]
    assert not hasattr(response, "access_token")

    ensure_student.assert_awaited_once()
    db.flush.assert_awaited_once()
    audit_event.assert_awaited_once()

    register_session.assert_not_awaited()
    create_token.assert_not_called()


@pytest.mark.asyncio
async def test_google_profile_completion_blocks_rejected_student(monkeypatch):
    claims = {
        "sub": "google-unit-rejected-001",
        "email": "25f3001237@ds.study.iitm.ac.in",
        "email_verified": True,
    }

    student_role = Role(
        name=RoleName.STUDENT,
        description="Student role",
    )

    user = User(
        email=claims["email"],
        full_name="Rejected Google Student",
        google_sub=claims["sub"],
        password_hash=None,
        is_active=False,
        approval_status="REJECTED",
    )
    user.id = __import__("uuid").uuid4()
    user.user_roles = [UserRole(role=student_role, is_primary=True)]

    db = MagicMock()
    db.execute = AsyncMock(return_value=mock_result(user))

    ensure_student = AsyncMock()
    audit_event = AsyncMock()

    monkeypatch.setattr(
        iam_router,
        "verify_google_credential",
        lambda credential: claims,
    )
    monkeypatch.setattr(iam_router, "_ensure_student_record", ensure_student)
    monkeypatch.setattr(iam_router, "record_audit_event", audit_event)

    profile = iam_router.StudentSignupProfileIn(
        roll_number="25F3001237",
        program="BS_DATA_SCIENCE",
        current_level="FOUNDATION",
        degree_type="STANDALONE",
        cgpa=8.5,
        active_backlogs=0,
        gender="Male",
        personal_email="student.personal@example.com",
        mobile_number="9876543210",
        state="Maharashtra",
        category="GENERAL",
        applying_track="FULL_TIME",
        target_domain="DATA_SCIENCE",
    )

    payload = iam_router.GoogleProfileCompletionRequest(
        credential="mock-google-token-123456789",
        student_profile=profile,
    )

    with pytest.raises(HTTPException) as exc:
        await iam_router.complete_google_student_profile(
            payload,
            make_request(),
            db,
        )

    assert exc.value.status_code == 403
    assert "rejected" in exc.value.detail.lower()

    ensure_student.assert_not_awaited()
    audit_event.assert_not_awaited()


@pytest.mark.asyncio
async def test_google_profile_completion_blocks_approved_inactive_student(
    monkeypatch,
):
    claims = {
        "sub": "google-unit-inactive-001",
        "email": "25f3001238@ds.study.iitm.ac.in",
        "email_verified": True,
    }

    student_role = Role(
        name=RoleName.STUDENT,
        description="Student role",
    )

    user = User(
        email=claims["email"],
        full_name="Inactive Google Student",
        google_sub=claims["sub"],
        password_hash=None,
        is_active=False,
        approval_status="APPROVED",
    )
    user.id = __import__("uuid").uuid4()
    user.user_roles = [UserRole(role=student_role, is_primary=True)]

    db = MagicMock()
    db.execute = AsyncMock(return_value=mock_result(user))

    ensure_student = AsyncMock()

    monkeypatch.setattr(
        iam_router,
        "verify_google_credential",
        lambda credential: claims,
    )
    monkeypatch.setattr(iam_router, "_ensure_student_record", ensure_student)

    profile = iam_router.StudentSignupProfileIn(
        roll_number="25F3001238",
        program="BS_DATA_SCIENCE",
        current_level="FOUNDATION",
        degree_type="STANDALONE",
        cgpa=8.5,
        active_backlogs=0,
        gender="Male",
        personal_email="student.personal@example.com",
        mobile_number="9876543210",
        state="Maharashtra",
        category="GENERAL",
        applying_track="FULL_TIME",
        target_domain="DATA_SCIENCE",
    )

    payload = iam_router.GoogleProfileCompletionRequest(
        credential="mock-google-token-123456789",
        student_profile=profile,
    )

    with pytest.raises(HTTPException) as exc:
        await iam_router.complete_google_student_profile(
            payload,
            make_request(),
            db,
        )

    assert exc.value.status_code == 403
    assert "inactive" in exc.value.detail.lower()
    ensure_student.assert_not_awaited()


@pytest.mark.asyncio
async def test_google_login_blocks_approved_student_with_incomplete_profile(
    monkeypatch,
):
    claims = {
        "sub": "google-unit-incomplete-001",
        "email": "25f3001239@ds.study.iitm.ac.in",
        "email_verified": True,
        "name": "Incomplete Google Student",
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

    incomplete_student = SimpleNamespace(
        roll_number="25F3001239",
        program="BS_DATA_SCIENCE",
        degree_type="STANDALONE",
        current_level="FOUNDATION",
        cgpa=8.5,
        active_backlogs=0,
        applying_track="FULL_TIME",
        target_domain=None,
        profile=SimpleNamespace(
            gender="Male",
            personal_email="student.personal@example.com",
            phone="9876543210",
            state="Maharashtra",
            category="GENERAL",
        ),
    )

    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            mock_result(user),
            mock_result(incomplete_student),
        ]
    )

    register_session = AsyncMock()
    create_token = MagicMock(return_value="unexpected-token")

    monkeypatch.setattr(
        iam_router,
        "verify_google_credential",
        lambda credential: claims,
    )
    monkeypatch.setattr(
        iam_router,
        "register_sliding_session",
        register_session,
    )
    monkeypatch.setattr(
        iam_router,
        "create_session_token",
        create_token,
    )

    response = await iam_router.google_login(
        GoogleLoginRequest(credential="mock-google-token-123456789"),
        make_request(),
        db,
    )

    assert response.approval_status == "PROFILE_REQUIRED"
    assert not hasattr(response, "access_token")

    register_session.assert_not_awaited()
    create_token.assert_not_called()


@pytest.mark.asyncio
async def test_google_login_returns_profile_required_for_returning_pending_student(
    monkeypatch,
):
    claims = {
        "sub": "google-unit-returning-pending-001",
        "email": "25f3001240@ds.study.iitm.ac.in",
        "email_verified": True,
        "name": "Returning Pending Student",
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
        is_active=False,
        approval_status="PENDING",
    )
    user.user_roles = [UserRole(role=student_role, is_primary=True)]

    incomplete_student = SimpleNamespace(
        roll_number="25F3001240",
        program="BS_DATA_SCIENCE",
        degree_type="STANDALONE",
        current_level="FOUNDATION",
        cgpa=8.5,
        active_backlogs=0,
        applying_track=None,
        target_domain=None,
        profile=None,
    )

    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            mock_result(user),
            mock_result(incomplete_student),
        ]
    )

    register_session = AsyncMock()
    create_token = MagicMock(return_value="unexpected-token")

    monkeypatch.setattr(
        iam_router,
        "verify_google_credential",
        lambda credential: claims,
    )
    monkeypatch.setattr(
        iam_router,
        "register_sliding_session",
        register_session,
    )
    monkeypatch.setattr(
        iam_router,
        "create_session_token",
        create_token,
    )

    response = await iam_router.google_login(
        GoogleLoginRequest(credential="mock-google-token-123456789"),
        make_request(),
        db,
    )

    assert response.approval_status == "PROFILE_REQUIRED"
    assert not hasattr(response, "access_token")

    register_session.assert_not_awaited()
    create_token.assert_not_called()
