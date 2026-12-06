import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy import text as sa_text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.modules.audit.service import list_audit_logs, record_audit_event
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.iam.security import (
    CurrentPrincipal,
    create_session_token,
    get_current_principal,
    register_sliding_session,
    require_roles,
    revoke_sliding_session,
    validate_email_for_role,
)
from app.modules.iam.seed import hash_password, verify_password
from app.shared.database import get_db

router = APIRouter(prefix="/api/v1", tags=["IAM & Audit"])

SELF_REGISTERABLE_ROLES = {RoleName.STUDENT, RoleName.RECRUITER, RoleName.EXAMINER}


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: str = "IITM Candidate"
    role: RoleName = RoleName.STUDENT


class GoogleLoginRequest(BaseModel):
    credential: str = Field(..., min_length=20, max_length=10000)


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(default="123456", min_length=4, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=255)
    role: RoleName
    organization_or_dept: Optional[str] = Field(default=None, max_length=255)


class RegistrationDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    remarks: Optional[str] = None


class AdminCreateUserRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=255)
    role: RoleName
    organization_or_dept: Optional[str] = Field(default=None, max_length=255)
    approval_status: Literal["APPROVED", "PENDING", "REJECTED", "WITHDRAWN"] = "APPROVED"
    password: str = Field(default="123456", min_length=4, max_length=128)


class AdminUpdateUserRequest(BaseModel):
    email: Optional[EmailStr] = None
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    role: Optional[RoleName] = None
    organization_or_dept: Optional[str] = Field(default=None, max_length=255)
    approval_status: Optional[Literal["APPROVED", "PENDING", "REJECTED", "WITHDRAWN"]] = None


class PendingRegistrationOut(BaseModel):
    user_id: str
    email: str
    full_name: str
    role: RoleName
    organization_or_dept: Optional[str]
    approval_status: str
    is_active: bool
    created_at: datetime


class SwitchRoleRequest(BaseModel):
    target_role: RoleName


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    email: str
    full_name: str
    active_role: RoleName
    available_roles: list[RoleName]


class GooglePendingApprovalResponse(BaseModel):
    user_id: str
    email: str
    full_name: str
    approval_status: str
    message: str


def verify_google_credential(credential: str) -> dict:
    """Verify a Google ID token and return its trusted claims."""
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google authentication is not configured.",
        )

    try:
        claims = id_token.verify_oauth2_token(
            credential,
            GoogleRequest(),
            settings.GOOGLE_CLIENT_ID,
        )
    except (GoogleAuthError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google credential.",
        ) from None

    issuer = claims.get("iss")
    if issuer not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google token issuer.",
        )

    if claims.get("email_verified") is not True:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your Google email address must be verified.",
        )

    email = claims.get("email")
    subject = claims.get("sub")
    if not isinstance(email, str) or not isinstance(subject, str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google credential is missing required identity claims.",
        )

    return claims


class AuditLogOut(BaseModel):
    id: str
    actor_id: Optional[str]
    actor_role: Optional[str]
    action: str
    entity_type: str
    entity_id: str
    before_state: Optional[dict]
    after_state: Optional[dict]
    created_at: datetime


@router.get("/auth/check-email")
async def check_email_availability(
    email: str,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str | bool]:
    normalized_email = email.strip().lower()
    existing = (
        await db.execute(select(User).where(func.lower(User.email) == normalized_email))
    ).scalar_one_or_none()
    if existing is not None:
        return {
            "exists": True,
            "email": normalized_email,
            "approval_status": existing.approval_status,
        }
    return {"exists": False, "email": normalized_email}


@router.post("/auth/register", response_model=PendingRegistrationOut, status_code=status.HTTP_201_CREATED)
async def register_account(
    payload: RegisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> PendingRegistrationOut:
    """Registers a new STUDENT, RECRUITER, or EXAMINER account in PENDING state awaiting Admin approval."""
    if payload.role not in SELF_REGISTERABLE_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator accounts cannot self-register. Contact Super Admin.",
        )

    validate_email_for_role(payload.email, payload.role)
    normalized_email = payload.email.strip().lower()

    existing = (
        await db.execute(select(User).where(func.lower(User.email) == normalized_email))
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"An account for {normalized_email} already exists (status: {existing.approval_status}).",
        )

    role_obj = (await db.execute(select(Role).where(Role.name == payload.role))).scalar_one_or_none()
    if role_obj is None:
        raise HTTPException(status_code=500, detail="System roles not initialized")

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        is_active=False,
        approval_status="PENDING",
        organization_or_dept=payload.organization_or_dept.strip() if payload.organization_or_dept else None,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    await db.flush()
    db.add(UserRole(user_id=user.id, role_id=role_obj.id, is_primary=True))
    await db.flush()

    await record_audit_event(
        db,
        actor_id=user.id,
        actor_role=payload.role.value,
        action="REGISTRATION_SUBMITTED",
        entity_type="User",
        entity_id=str(user.id),
        after_state={
            "email": user.email,
            "role": payload.role.value,
            "approval_status": "PENDING",
            "organization_or_dept": user.organization_or_dept,
        },
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )

    return PendingRegistrationOut(
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        role=payload.role,
        organization_or_dept=user.organization_or_dept,
        approval_status=user.approval_status,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.get("/admin/registrations", response_model=list[PendingRegistrationOut])
async def list_registrations(
    status_filter: Optional[str] = None,
    _: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[PendingRegistrationOut]:
    stmt = (
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .order_by(User.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(User.approval_status == status_filter.upper())

    users = (await db.execute(stmt)).scalars().all()
    results: list[PendingRegistrationOut] = []
    for u in users:
        primary_role = u.user_roles[0].role.name if u.user_roles else RoleName.STUDENT
        results.append(
            PendingRegistrationOut(
                user_id=str(u.id),
                email=u.email,
                full_name=u.full_name,
                role=primary_role,
                organization_or_dept=u.organization_or_dept,
                approval_status=u.approval_status,
                is_active=u.is_active,
                created_at=u.created_at,
            )
        )
    return results


@router.post("/admin/registrations/{user_id}/decision", response_model=PendingRegistrationOut)
async def decide_registration(
    user_id: uuid.UUID,
    payload: RegistrationDecisionRequest,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> PendingRegistrationOut:
    stmt = (
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.id == user_id)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User registration not found")

    if user.approval_status == "APPROVED" and payload.decision == "REJECTED":
        raise HTTPException(
            status_code=400,
            detail="Approved accounts cannot be rejected. Use Edit or Delete instead.",
        )

    before = {"approval_status": user.approval_status, "is_active": user.is_active}
    user.approval_status = payload.decision
    user.is_active = payload.decision == "APPROVED"
    await db.flush()

    primary_role = user.user_roles[0].role.name if user.user_roles else RoleName.STUDENT
    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action=f"REGISTRATION_{payload.decision}",
        entity_type="User",
        entity_id=str(user.id),
        before_state=before,
        after_state={
            "approval_status": user.approval_status,
            "is_active": user.is_active,
            "remarks": payload.remarks,
        },
        ip_address=request.client.host if request.client else None,
    )

    return PendingRegistrationOut(
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        role=primary_role,
        organization_or_dept=user.organization_or_dept,
        approval_status=user.approval_status,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.post("/admin/users", response_model=PendingRegistrationOut, status_code=status.HTTP_201_CREATED)
async def admin_create_user(
    payload: AdminCreateUserRequest,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> PendingRegistrationOut:
    normalized_email = payload.email.strip().lower()
    existing = (
        await db.execute(select(User).where(func.lower(User.email) == normalized_email))
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail=f"User with email '{normalized_email}' already exists.")

    role_row = (await db.execute(select(Role).where(Role.name == payload.role))).scalar_one_or_none()
    if role_row is None:
        role_row = Role(name=payload.role, description=f"{payload.role.value} portal role")
        db.add(role_row)
        await db.flush()

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        organization_or_dept=(payload.organization_or_dept or "IITM BS Portal").strip(),
        approval_status=payload.approval_status,
        is_active=payload.approval_status == "APPROVED",
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    await db.flush()

    db.add(
        UserRole(
            user_id=user.id,
            role_id=role_row.id,
            assigned_by=principal.user.id,
            is_primary=True,
        )
    )
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="ADMIN_USER_CREATED",
        entity_type="User",
        entity_id=str(user.id),
        after_state={
            "email": user.email,
            "full_name": user.full_name,
            "role": payload.role.value,
            "approval_status": user.approval_status,
        },
        ip_address=request.client.host if request.client else None,
    )

    return PendingRegistrationOut(
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        role=payload.role,
        organization_or_dept=user.organization_or_dept,
        approval_status=user.approval_status,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.patch("/admin/users/{user_id}", response_model=PendingRegistrationOut)
async def admin_update_user(
    user_id: uuid.UUID,
    payload: AdminUpdateUserRequest,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> PendingRegistrationOut:
    stmt = (
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.id == user_id)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User record not found")

    prev_role = user.user_roles[0].role.name if user.user_roles else RoleName.STUDENT
    before = {
        "email": user.email,
        "full_name": user.full_name,
        "role": prev_role.value,
        "organization_or_dept": user.organization_or_dept,
        "approval_status": user.approval_status,
    }

    if payload.email is not None:
        normalized_email = payload.email.strip().lower()
        if normalized_email != user.email:
            dup = (
                await db.execute(select(User).where(func.lower(User.email) == normalized_email))
            ).scalar_one_or_none()
            if dup is not None:
                raise HTTPException(
                    status_code=409, detail=f"Email '{normalized_email}' is already registered."
                )
            user.email = normalized_email

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()

    if payload.organization_or_dept is not None:
        user.organization_or_dept = payload.organization_or_dept.strip()

    if payload.approval_status is not None:
        user.approval_status = payload.approval_status
        user.is_active = payload.approval_status == "APPROVED"

    active_role = prev_role
    if payload.role is not None and payload.role != prev_role:
        role_row = (await db.execute(select(Role).where(Role.name == payload.role))).scalar_one_or_none()
        if role_row is None:
            role_row = Role(name=payload.role, description=f"{payload.role.value} portal role")
            db.add(role_row)
            await db.flush()
        for existing_ur in list(user.user_roles):
            await db.delete(existing_ur)
        await db.flush()
        db.add(
            UserRole(
                user_id=user.id,
                role_id=role_row.id,
                assigned_by=principal.user.id,
                is_primary=True,
            )
        )
        active_role = payload.role

    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="ADMIN_USER_UPDATED",
        entity_type="User",
        entity_id=str(user.id),
        before_state=before,
        after_state={
            "email": user.email,
            "full_name": user.full_name,
            "role": active_role.value,
            "organization_or_dept": user.organization_or_dept,
            "approval_status": user.approval_status,
        },
        ip_address=request.client.host if request.client else None,
    )

    return PendingRegistrationOut(
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        role=active_role,
        organization_or_dept=user.organization_or_dept,
        approval_status=user.approval_status,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.delete("/admin/users/{user_id}", status_code=status.HTTP_200_OK)
async def admin_delete_user(
    user_id: uuid.UUID,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    if user_id == principal.user.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own active Admin account.")

    stmt = (
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.id == user_id)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User record not found")

    role_names = {ur.role.name for ur in user.user_roles}
    if user.email.lower() == "placement.admin@iitm.ac.in" or (
        (RoleName.ADMIN in role_names or RoleName.SUPER_ADMIN in role_names) and len(role_names) == 1
    ):
        raise HTTPException(status_code=403, detail="Protected Admin accounts cannot be deleted.")

    snapshot = {
        "email": user.email,
        "full_name": user.full_name,
        "roles": [r.value for r in role_names],
    }

    # Delete any child records referencing students.id first
    # Clean up user-linked relational records.
    # Student child records are removed through FK ON DELETE CASCADE.
    cleanup_statements = [
        "UPDATE audit_logs SET actor_id = NULL WHERE actor_id = :uid",
        "UPDATE configuration_settings SET updated_by = NULL WHERE updated_by = :uid",
        "UPDATE user_roles SET assigned_by = NULL WHERE assigned_by = :uid",
        "DELETE FROM students WHERE user_id = :uid",
    ]

    for stmt_sql in cleanup_statements:
        await db.execute(sa_text(stmt_sql), {"uid": user_id})

    # Clean up denormalized records only for student accounts.
    if RoleName.STUDENT in role_names:
        student_roll = user.email.split("@", 1)[0].strip().upper()
        student_email = user.email.strip().lower()

        student_cleanup_statements = [
            "DELETE FROM portal_examiner_evaluation_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM one_on_one_slot_records WHERE lower(student_email) = :student_email",
            "DELETE FROM student_training_stage_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM activity_point_submission_records WHERE lower(student_email) = :student_email",
            "DELETE FROM student_profile_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM student_resume_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM portal_job_application_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM portal_interview_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM portal_offer_letter_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM helpdesk_ticket_records WHERE lower(raised_by_email) = :student_email",
            "DELETE FROM portal_state_snapshots WHERE scope_key = :docs_key",
        ]

        params = {
            "student_roll": student_roll,
            "student_email": student_email,
            "docs_key": f"STUDENT_DOCS::{student_roll}",
        }

        for stmt_sql in student_cleanup_statements:
            await db.execute(sa_text(stmt_sql), params)

    await db.delete(user)
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="ADMIN_USER_DELETED",
        entity_type="User",
        entity_id=str(user_id),
        before_state=snapshot,
        ip_address=request.client.host if request.client else None,
    )
    return {"status": "deleted", "user_id": str(user_id)}


@router.post(
    "/auth/google",
    response_model=AuthResponse | GooglePendingApprovalResponse,
)
async def google_login(
    payload: GoogleLoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse | GooglePendingApprovalResponse:
    """Authenticate IITM students using a verified Google ID token."""

    claims = await run_in_threadpool(
        verify_google_credential,
        payload.credential,
    )

    email = claims["email"].strip().lower()
    google_sub = claims["sub"]
    validate_email_for_role(email, RoleName.STUDENT)

    # Look up the Google identity first, then the verified email.
    stmt = (
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.google_sub == google_sub)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()

    if user is not None and user.email.strip().lower() != email:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google identity does not match the registered account email.",
        )

    if user is None:
        stmt = (
            select(User)
            .options(selectinload(User.user_roles).selectinload(UserRole.role))
            .where(func.lower(User.email) == email)
        )
        user = (await db.execute(stmt)).scalar_one_or_none()

    if user is None:
        student_role = (
            await db.execute(select(Role).where(Role.name == RoleName.STUDENT))
        ).scalar_one_or_none()

        if student_role is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Student role is not initialized.",
            )

        full_name = claims.get("name") or email.split("@")[0]
        picture = claims.get("picture")

        user = User(
            email=email,
            full_name=full_name[:255],
            avatar_url=picture[:512] if isinstance(picture, str) else None,
            google_sub=google_sub,
            password_hash=None,
            is_active=False,
            approval_status="PENDING",
            organization_or_dept="IIT Madras",
        )
        db.add(user)
        await db.flush()

        db.add(
            UserRole(
                user_id=user.id,
                role_id=student_role.id,
                is_primary=True,
            )
        )
        await db.flush()

        await record_audit_event(
            db,
            actor_id=user.id,
            actor_role=RoleName.STUDENT.value,
            action="REGISTRATION_SUBMITTED",
            entity_type="User",
            entity_id=str(user.id),
            after_state={
                "email": email,
                "role": RoleName.STUDENT.value,
                "approval_status": "PENDING",
                "auth_provider": "GOOGLE",
            },
            ip_address=request.client.host if request.client else None,
            user_agent=request.headers.get("user-agent"),
        )

        return GooglePendingApprovalResponse(
            user_id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            approval_status="PENDING",
            message=(
                "Your IIT Madras account has been registered. Please wait for Placement Admin approval."
            ),
        )

    available_roles = [ur.role.name for ur in user.user_roles]

    if RoleName.STUDENT not in available_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google authentication is available only for student accounts.",
        )

    if user.google_sub is None:
        user.google_sub = google_sub
        if isinstance(claims.get("picture"), str):
            user.avatar_url = claims["picture"][:512]
        await db.flush()
    elif user.google_sub != google_sub:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is linked to a different Google identity.",
        )

    if user.approval_status != "APPROVED":
        message = (
            "Your registration was rejected by Placement Admin."
            if user.approval_status == "REJECTED"
            else "Your registration is pending Placement Admin approval."
        )
        return GooglePendingApprovalResponse(
            user_id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            approval_status=user.approval_status,
            message=message,
        )

    if not user.is_active:
        return GooglePendingApprovalResponse(
            user_id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            approval_status="INACTIVE",
            message="Your account is inactive. Please contact Placement Admin.",
        )

    user.last_login_at = datetime.now(timezone.utc)

    session_id = str(uuid.uuid4())
    await register_sliding_session(session_id, user.id)
    token = create_session_token(
        user.id,
        RoleName.STUDENT,
        session_id,
    )

    await record_audit_event(
        db,
        actor_id=user.id,
        actor_role=RoleName.STUDENT.value,
        action="USER_LOGIN",
        entity_type="User",
        entity_id=str(user.id),
        after_state={
            "email": user.email,
            "active_role": RoleName.STUDENT.value,
            "auth_provider": "GOOGLE",
        },
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )

    return AuthResponse(
        access_token=token,
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        active_role=RoleName.STUDENT,
        available_roles=available_roles,
    )


@router.post("/auth/sso-login", response_model=AuthResponse)
async def sso_login(
    payload: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    """Authenticates approved users via domain-validated SSO and establishes a 30m sliding session."""
    validate_email_for_role(payload.email, payload.role)

    stmt = (
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.email == payload.email.lower())
    )
    user = (await db.execute(stmt)).scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    is_valid, needs_rehash = verify_password(
        payload.password,
        user.password_hash,
    )

    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if needs_rehash:
        user.password_hash = hash_password(payload.password)
        await db.flush()

    if user.approval_status == "PENDING" or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Your registration was rejected by Placement Admin."
                if user.approval_status == "REJECTED"
                else "Your registration is pending Placement Admin approval."
            ),
        )

    available_roles = [ur.role.name for ur in user.user_roles]
    if payload.role not in available_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"User does not hold role {payload.role.value}",
        )

    user.last_login_at = datetime.now(timezone.utc)
    session_id = str(uuid.uuid4())
    await register_sliding_session(session_id, user.id)
    token = create_session_token(user.id, payload.role, session_id)

    await record_audit_event(
        db,
        actor_id=user.id,
        actor_role=payload.role.value,
        action="USER_LOGIN",
        entity_type="User",
        entity_id=str(user.id),
        after_state={"email": user.email, "active_role": payload.role.value},
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )

    return AuthResponse(
        access_token=token,
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        active_role=payload.role,
        available_roles=available_roles,
    )


@router.post("/auth/switch-role", response_model=AuthResponse)
async def switch_role(
    payload: SwitchRoleRequest,
    request: Request,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    if payload.target_role not in principal.all_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role {payload.target_role.value} is not assigned to your account.",
        )

    previous_role = principal.active_role
    token = create_session_token(principal.user.id, payload.target_role, principal.session_id)

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=payload.target_role.value,
        action="ROLE_SWITCH",
        entity_type="User",
        entity_id=str(principal.user.id),
        before_state={"active_role": previous_role.value},
        after_state={"active_role": payload.target_role.value},
        ip_address=request.client.host if request.client else None,
    )

    return AuthResponse(
        access_token=token,
        user_id=str(principal.user.id),
        email=principal.user.email,
        full_name=principal.user.full_name,
        active_role=payload.target_role,
        available_roles=principal.all_roles,
    )


@router.post("/auth/logout")
async def logout_session(
    request: Request,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    await revoke_sliding_session(principal.session_id)
    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="USER_LOGOUT",
        entity_type="User",
        entity_id=str(principal.user.id),
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )
    return {"status": "logged_out"}


@router.get("/auth/me", response_model=AuthResponse)
async def get_me(principal: CurrentPrincipal = Depends(get_current_principal)) -> AuthResponse:
    token = create_session_token(principal.user.id, principal.active_role, principal.session_id)
    return AuthResponse(
        access_token=token,
        user_id=str(principal.user.id),
        email=principal.user.email,
        full_name=principal.user.full_name,
        active_role=principal.active_role,
        available_roles=principal.all_roles,
    )


@router.get("/audit-logs", response_model=list[AuditLogOut])
async def get_audit_trail(
    limit: int = 50,
    entity_type: Optional[str] = None,
    _: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[AuditLogOut]:
    rows = await list_audit_logs(db, limit=min(limit, 200), entity_type=entity_type)
    return [
        AuditLogOut(
            id=str(r.id),
            actor_id=str(r.actor_id) if r.actor_id else None,
            actor_role=r.actor_role,
            action=r.action,
            entity_type=r.entity_type,
            entity_id=r.entity_id,
            before_state=r.before_state,
            after_state=r.after_state,
            created_at=r.created_at,
        )
        for r in rows
    ]
