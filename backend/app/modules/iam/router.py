import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator
from pydantic.alias_generators import to_camel
from sqlalchemy import func, select
from sqlalchemy import text as sa_text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.modules.audit.service import list_audit_logs, record_audit_event
from app.modules.iam.models import ExaminerProfile, RecruiterProfile, Role, RoleName, User, UserRole
from app.modules.iam.security import (
    CurrentPrincipal,
    create_session_token,
    get_current_principal,
    register_sliding_session,
    require_roles,
    revoke_sliding_session,
    revoke_user_sessions,
    validate_email_for_role,
)
from app.modules.iam.seed import hash_password, verify_password
from app.modules.portal_state.models import PortalStateSnapshot
from app.modules.student.models import (
    DegreeType,
    ProgramLevel,
    ProgramType,
    Student,
    StudentApplyingTrack,
    StudentCategory,
    StudentProfile,
    StudentTargetDomain,
    WorkDomain,
)
from app.shared.database import get_db

router = APIRouter(prefix="/api/v1", tags=["IAM & Audit"])

SELF_REGISTERABLE_ROLES = {
    RoleName.STUDENT,
    RoleName.RECRUITER,
    RoleName.EXAMINER,
    RoleName.PLACEMENT_COORDINATOR,
}


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: str = "IITM Candidate"
    role: RoleName = RoleName.STUDENT


class GoogleLoginRequest(BaseModel):
    credential: str = Field(..., min_length=20, max_length=10000)


class GoogleProfileCompletionRequest(BaseModel):
    credential: str = Field(..., min_length=20, max_length=10000)
    student_profile: "StudentSignupProfileIn"


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    full_name: str = Field(..., min_length=3, max_length=255)
    role: RoleName
    organization_or_dept: Optional[str] = Field(default=None, max_length=255)
    recruiter_profile: Optional["RecruiterProfileDetailsIn"] = None
    examiner_profile: Optional["ExaminerProfileDetailsIn"] = None
    student_profile: Optional["StudentSignupProfileIn"] = None

    @model_validator(mode="after")
    def validate_profile_role(self) -> "RegisterRequest":
        if self.role == RoleName.STUDENT and self.student_profile is None:
            raise ValueError("Student registration requires a complete student profile.")
        if self.role != RoleName.STUDENT and self.student_profile is not None:
            raise ValueError("student_profile is only valid for STUDENT registrations")
        if self.role != RoleName.RECRUITER and self.recruiter_profile is not None:
            raise ValueError("recruiter_profile is only valid for RECRUITER registrations")
        if self.role != RoleName.EXAMINER and self.examiner_profile is not None:
            raise ValueError("examiner_profile is only valid for EXAMINER registrations")
        return self


class StudentSignupProfileIn(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    roll_number: str = Field(..., min_length=8, max_length=32)
    program: ProgramType
    current_level: ProgramLevel
    degree_type: DegreeType
    cgpa: Decimal = Field(..., ge=Decimal("0.00"), le=Decimal("10.00"))
    active_backlogs: int = Field(..., ge=0)
    gender: str = Field(..., min_length=1, max_length=32)
    personal_email: EmailStr
    mobile_number: str = Field(..., min_length=8, max_length=24)
    state: str = Field(..., min_length=2, max_length=100)
    category: StudentCategory
    is_working_professional: bool = False
    years_of_experience: Optional[Decimal] = Field(default=None, ge=Decimal("0.0"), le=Decimal("50.0"))
    work_domain: Optional[WorkDomain] = None
    present_company: Optional[str] = Field(default=None, max_length=160)
    work_location: Optional[str] = Field(default=None, max_length=120)
    current_ctc_lpa: Optional[Decimal] = Field(default=None, ge=Decimal("0.0"), le=Decimal("500.0"))
    applying_track: StudentApplyingTrack
    target_domain: StudentTargetDomain

    @model_validator(mode="after")
    def validate_working_professional_fields(self) -> "StudentSignupProfileIn":
        if self.is_working_professional:
            if self.years_of_experience is None:
                raise ValueError("years_of_experience is required when is_working_professional is True")
            if self.work_domain is None:
                raise ValueError("work_domain is required when is_working_professional is True")
            if not self.present_company or not self.present_company.strip():
                raise ValueError("present_company is required when is_working_professional is True")
            if not self.work_location or not self.work_location.strip():
                raise ValueError("work_location is required when is_working_professional is True")
            if self.current_ctc_lpa is None:
                raise ValueError("current_ctc_lpa is required when is_working_professional is True")
        return self


class RecruiterProfileDetailsIn(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    mobile_number: str = Field(..., min_length=8, max_length=24)
    company_name: str = Field(..., min_length=1, max_length=160)
    company_type: Literal["PRODUCT", "MNC_ENTERPRISE", "STARTUP", "CONSULTING_ANALYTICS", "RESEARCH_PSU"]
    company_size: str = Field(..., min_length=1, max_length=80)
    founded_year: Optional[str] = Field(default=None, max_length=4)
    company_website: str = Field(..., min_length=1, max_length=255)
    company_linkedin_url: Optional[str] = Field(default=None, max_length=255)
    cin_or_gst_number: Optional[str] = Field(default=None, max_length=64)
    headquarters_location: str = Field(..., min_length=1, max_length=160)
    hiring_locations: str = Field(..., min_length=1, max_length=500)
    work_mode: Literal["HYBRID", "ONSITE", "REMOTE", "FLEXIBLE"]
    company_overview: str = Field(..., min_length=1, max_length=5000)
    designation: str = Field(..., min_length=1, max_length=160)
    linkedin_url: str = Field(..., min_length=1, max_length=255)
    hiring_mode: Literal["INTERNSHIP", "FULL_TIME", "BOTH"]
    target_roles: str = Field(..., min_length=1, max_length=500)
    expected_headcount: str = Field(..., min_length=1, max_length=80)
    compensation_range: str = Field(..., min_length=1, max_length=160)
    policy_accepted: bool


class ExaminerProfileDetailsIn(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    mobile_number: str = Field(..., min_length=8, max_length=24)
    category: Literal["IITM_FACULTY", "IITM_RESEARCH_TA", "INDUSTRY_MENTOR", "IITM_ALUMNI"]
    organization: str = Field(..., min_length=1, max_length=255)
    designation: str = Field(..., min_length=1, max_length=160)
    years_experience: float = Field(..., ge=0, le=70)
    linkedin_url: str = Field(..., min_length=1, max_length=255)
    portfolio_or_scholar_url: Optional[str] = Field(default=None, max_length=255)
    evaluation_domain: Literal["DATA_SCIENCE", "SOFTWARE_DEVELOPMENT", "BOTH"]
    specializations: str = Field(..., min_length=1, max_length=500)
    weekly_viva_capacity: int = Field(..., ge=0, le=100)
    preferred_time_window: str = Field(..., min_length=1, max_length=120)
    cv_drive_url: Optional[str] = Field(default=None, max_length=512)
    coi_accepted: bool


class RecruiterProfileDetailsOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, from_attributes=True, populate_by_name=True)

    mobile_number: Optional[str]
    company_name: Optional[str]
    company_type: Optional[str]
    company_size: Optional[str]
    founded_year: Optional[str]
    company_website: Optional[str]
    company_linkedin_url: Optional[str]
    cin_or_gst_number: Optional[str]
    headquarters_location: Optional[str]
    hiring_locations: Optional[str]
    work_mode: Optional[str]
    company_overview: Optional[str]
    designation: Optional[str]
    linkedin_url: Optional[str]
    hiring_mode: Optional[str]
    target_roles: Optional[str]
    expected_headcount: Optional[str]
    compensation_range: Optional[str]
    policy_accepted: Optional[bool]


class ExaminerProfileDetailsOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, from_attributes=True, populate_by_name=True)

    mobile_number: Optional[str]
    category: Optional[str]
    organization: Optional[str]
    designation: Optional[str]
    years_experience: Optional[float]
    linkedin_url: Optional[str]
    portfolio_or_scholar_url: Optional[str]
    evaluation_domain: Optional[str]
    specializations: Optional[str]
    weekly_viva_capacity: Optional[int]
    preferred_time_window: Optional[str]
    cv_drive_url: Optional[str]
    coi_accepted: Optional[bool]


RegisterRequest.model_rebuild()

GoogleProfileCompletionRequest.model_rebuild()


async def _ensure_student_record(
    db: AsyncSession,
    user: User,
    profile_details: Optional[StudentSignupProfileIn] = None,
) -> Optional[Student]:
    stmt = select(Student).options(selectinload(Student.profile)).where(Student.user_id == user.id)
    student = (await db.execute(stmt)).scalar_one_or_none()

    # Login, role conversion and account provisioning must not
    # fabricate a Student without submitted academic information.
    if profile_details is None:
        return student

    normalized_roll = profile_details.roll_number.strip().upper()

    if not normalized_roll or len(normalized_roll) > 32:
        raise HTTPException(
            status_code=422,
            detail="A valid student roll number is required.",
        )

    # Check uniqueness for both new and existing Student records.
    roll_query = select(Student).where(func.upper(Student.roll_number) == normalized_roll)

    if student is not None:
        roll_query = roll_query.where(Student.id != student.id)

    existing_roll = (await db.execute(roll_query)).scalar_one_or_none()

    if existing_roll is not None:
        raise HTTPException(
            status_code=409,
            detail="A student already uses this roll number.",
        )

    if student is None:
        student = Student(
            user_id=user.id,
            roll_number=normalized_roll,
            program=profile_details.program,
            degree_type=profile_details.degree_type,
            current_level=profile_details.current_level,
            cgpa=profile_details.cgpa,
            active_backlogs=profile_details.active_backlogs,
            applying_track=profile_details.applying_track,
            target_domain=profile_details.target_domain,
        )

        # Initialize the relationship before flushing the new Student.
        student_profile = StudentProfile()
        student.profile = student_profile

        db.add(student)
        await db.flush()

    else:
        student.roll_number = normalized_roll
        student.program = profile_details.program
        student.degree_type = profile_details.degree_type
        student.current_level = profile_details.current_level
        student.cgpa = profile_details.cgpa
        student.active_backlogs = profile_details.active_backlogs
        student.applying_track = profile_details.applying_track
        student.target_domain = profile_details.target_domain

        # Ensure the student has a profile, creating one if necessary.
        student_profile = student.profile

        if student_profile is None:
            student_profile = StudentProfile(student_id=student.id)
            student.profile = student_profile
            db.add(student_profile)

    if student_profile is None:
        student_profile = StudentProfile(student_id=student.id)
        db.add(student_profile)

    student_profile.gender = profile_details.gender.strip()
    student_profile.personal_email = str(profile_details.personal_email).strip().lower()
    student_profile.phone = profile_details.mobile_number.strip()
    student_profile.state = profile_details.state.strip()
    student_profile.category = profile_details.category
    student_profile.is_working_professional = profile_details.is_working_professional
    student_profile.years_of_experience = profile_details.years_of_experience
    student_profile.work_domain = profile_details.work_domain
    student_profile.present_company = (
        profile_details.present_company.strip() if profile_details.present_company else None
    )
    student_profile.work_location = (
        profile_details.work_location.strip() if profile_details.work_location else None
    )
    student_profile.current_ctc_lpa = profile_details.current_ctc_lpa

    await db.flush()
    return student


def _student_profile_is_complete(student: Optional[Student]) -> bool:
    if student is None or student.profile is None:
        return False

    profile = student.profile

    required_student_fields = (
        student.roll_number,
        student.program,
        student.degree_type,
        student.current_level,
        student.cgpa,
        student.active_backlogs,
        student.applying_track,
        student.target_domain,
    )

    required_profile_fields = (
        profile.gender,
        profile.personal_email,
        profile.phone,
        profile.state,
        profile.category,
    )

    if not all(
        value is not None and (not isinstance(value, str) or bool(value.strip()))
        for value in (*required_student_fields, *required_profile_fields)
    ):
        return False

    if getattr(profile, "is_working_professional", False):
        required_professional_fields = (
            profile.years_of_experience,
            profile.work_domain,
            profile.present_company,
            profile.work_location,
            profile.current_ctc_lpa,
        )

        if not all(
            value is not None and (not isinstance(value, str) or bool(value.strip()))
            for value in required_professional_fields
        ):
            return False

    return True


def _registration_response(user: User, role: RoleName) -> "PendingRegistrationOut":
    recruiter_profile = (
        RecruiterProfileDetailsOut.model_validate(user.recruiter_profile)
        if role == RoleName.RECRUITER
        and user.recruiter_profile is not None
        and user.recruiter_profile.company_name
        else None
    )
    examiner_profile = (
        ExaminerProfileDetailsOut.model_validate(user.examiner_profile)
        if role == RoleName.EXAMINER and user.examiner_profile is not None and user.examiner_profile.category
        else None
    )
    return PendingRegistrationOut(
        user_id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        role=role,
        organization_or_dept=user.organization_or_dept,
        approval_status=user.approval_status,
        is_active=user.is_active,
        created_at=user.created_at,
        recruiter_profile=recruiter_profile,
        examiner_profile=examiner_profile,
    )


class RegistrationDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    remarks: Optional[str] = None


class AdminCreateUserRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=255)
    role: RoleName
    organization_or_dept: Optional[str] = Field(default=None, max_length=255)
    approval_status: Literal["APPROVED", "PENDING", "REJECTED", "WITHDRAWN"] = "APPROVED"
    password: str = Field(..., min_length=4, max_length=128)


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
    recruiter_profile: Optional[RecruiterProfileDetailsOut] = None
    examiner_profile: Optional[ExaminerProfileDetailsOut] = None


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
    """Registers any account except ADMIN in PENDING state awaiting Admin approval."""
    if payload.role not in SELF_REGISTERABLE_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator accounts cannot self-register. Contact Admin.",
        )

    validate_email_for_role(payload.email, payload.role)
    normalized_email = payload.email.strip().lower()

    if payload.role == RoleName.PLACEMENT_COORDINATOR:
        domain = normalized_email.rsplit("@", 1)[-1]
        is_iitm = domain == "iitm.ac.in" or domain.endswith(".iitm.ac.in")
        # ds.study.iitm.ac.in and the like are student addresses.
        if not is_iitm or domain.endswith(".study.iitm.ac.in"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Coordinator accounts need an IIT Madras staff email address.",
            )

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
    if payload.role == RoleName.RECRUITER:
        profile_fields = payload.recruiter_profile.model_dump() if payload.recruiter_profile else {}
        user.recruiter_profile = RecruiterProfile(**profile_fields)
    elif payload.role == RoleName.EXAMINER:
        profile_fields = payload.examiner_profile.model_dump() if payload.examiner_profile else {}
        user.examiner_profile = ExaminerProfile(**profile_fields)
    db.add(user)
    await db.flush()
    if payload.role == RoleName.STUDENT:
        await _ensure_student_record(db, user, payload.student_profile)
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

    return _registration_response(user, payload.role)


@router.get("/examiners/approved")
async def list_approved_examiners(
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, str]]:
    """Return only active, approved Examiner accounts for slot scheduling."""

    if not principal.user.is_active or str(principal.user.approval_status).upper() != "APPROVED":
        raise HTTPException(
            status_code=403,
            detail="Your account must be active and approved.",
        )

    rows = (
        await db.execute(
            select(User.id, User.full_name, User.email)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .where(
                Role.name == RoleName.EXAMINER,
                User.is_active.is_(True),
                func.upper(User.approval_status) == "APPROVED",
            )
            .order_by(func.lower(User.full_name))
        )
    ).all()

    return [
        {
            "id": str(row.id),
            "full_name": row.full_name or "",
            "email": row.email,
        }
        for row in rows
    ]


@router.get("/admin/registrations", response_model=list[PendingRegistrationOut])
async def list_registrations(
    status_filter: Optional[str] = None,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.PLACEMENT_COORDINATOR)),
    db: AsyncSession = Depends(get_db),
) -> list[PendingRegistrationOut]:
    stmt = (
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.recruiter_profile),
            selectinload(User.examiner_profile),
        )
        .where(User.approval_status != "")
        .order_by(User.created_at.desc())
    )

    if status_filter:
        stmt = stmt.where(User.approval_status == status_filter.upper())

    users = (await db.execute(stmt)).scalars().all()
    results: list[PendingRegistrationOut] = []

    for u in users:
        assigned_roles = [getattr(ur.role.name, "value", ur.role.name) for ur in u.user_roles]

        if principal.active_role == RoleName.PLACEMENT_COORDINATOR:
            # Coordinators can view Students and approved Examiners.
            if RoleName.STUDENT.value in assigned_roles:
                primary_role = RoleName.STUDENT.value
            elif RoleName.EXAMINER.value in assigned_roles and u.approval_status == "APPROVED":
                primary_role = RoleName.EXAMINER.value
            else:
                continue
        else:
            # Preserve existing Admin behaviour.
            primary_role = u.user_roles[0].role.name if u.user_roles else RoleName.STUDENT

        results.append(_registration_response(u, primary_role))

    return results


@router.post("/admin/registrations/{user_id}/decision", response_model=PendingRegistrationOut)
async def decide_registration(
    user_id: uuid.UUID,
    payload: RegistrationDecisionRequest,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> PendingRegistrationOut:
    stmt = (
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.recruiter_profile),
            selectinload(User.examiner_profile),
        )
        .where(User.id == user_id)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User registration not found")

    if payload.decision == "APPROVED":
        role_names = {ur.role.name for ur in user.user_roles}

        if RoleName.STUDENT in role_names:
            student = (
                await db.execute(
                    select(Student).options(selectinload(Student.profile)).where(Student.user_id == user.id)
                )
            ).scalar_one_or_none()

            if not _student_profile_is_complete(student):
                raise HTTPException(
                    status_code=422,
                    detail="Cannot approve student: the student profile is incomplete.",
                )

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

    return _registration_response(user, primary_role)


@router.post("/admin/users", response_model=PendingRegistrationOut, status_code=status.HTTP_201_CREATED)
async def admin_create_user(
    payload: AdminCreateUserRequest,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> PendingRegistrationOut:
    if payload.role == RoleName.STUDENT and payload.approval_status == "APPROVED":
        raise HTTPException(
            status_code=422,
            detail=(
                "Cannot create an approved student account without a complete "
                "student profile. Create the account as PENDING instead."
            ),
        )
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

    if payload.role == RoleName.STUDENT:
        await _ensure_student_record(db, user)

    if payload.role == RoleName.RECRUITER:
        user.recruiter_profile = RecruiterProfile()
    elif payload.role == RoleName.EXAMINER:
        user.examiner_profile = ExaminerProfile()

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

    return _registration_response(user, payload.role)


@router.patch("/admin/users/{user_id}", response_model=PendingRegistrationOut)
async def admin_update_user(
    user_id: uuid.UUID,
    payload: AdminUpdateUserRequest,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> PendingRegistrationOut:
    stmt = (
        select(User)
        .options(
            selectinload(User.user_roles).selectinload(UserRole.role),
            selectinload(User.recruiter_profile),
            selectinload(User.examiner_profile),
        )
        .where(User.id == user_id)
    )
    user = (await db.execute(stmt)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User record not found")

    role_names = {ur.role.name for ur in user.user_roles}

    is_protected_admin = user.email.lower() == "placement.admin@iitm.ac.in" or (
        RoleName.ADMIN in role_names and len(role_names) == 1
    )

    if is_protected_admin:
        raise HTTPException(
            status_code=403,
            detail="Protected Admin accounts cannot be modified.",
        )

    prev_role = user.user_roles[0].role.name if user.user_roles else RoleName.STUDENT
    role_changed = payload.role is not None and payload.role != prev_role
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

    effective_role = payload.role if payload.role is not None else prev_role
    effective_approval_status = (
        payload.approval_status if payload.approval_status is not None else user.approval_status
    )

    if effective_role == RoleName.STUDENT and effective_approval_status == "APPROVED":
        student = (
            await db.execute(
                select(Student).options(selectinload(Student.profile)).where(Student.user_id == user.id)
            )
        ).scalar_one_or_none()

        if not _student_profile_is_complete(student):
            raise HTTPException(
                status_code=422,
                detail="Cannot approve student: the student profile is incomplete.",
            )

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
        if payload.role == RoleName.RECRUITER and user.recruiter_profile is None:
            user.recruiter_profile = RecruiterProfile()
        elif payload.role == RoleName.EXAMINER and user.examiner_profile is None:
            user.examiner_profile = ExaminerProfile()
        active_role = payload.role

    if active_role == RoleName.STUDENT:
        await _ensure_student_record(db, user)

    await db.flush()
    account_deactivated = payload.approval_status is not None and payload.approval_status != "APPROVED"

    if role_changed or account_deactivated:
        await revoke_user_sessions(user.id)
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

    return _registration_response(user, active_role)


@router.delete("/admin/users/{user_id}", status_code=status.HTTP_200_OK)
async def admin_delete_user(
    user_id: uuid.UUID,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN)),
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
        (RoleName.ADMIN in role_names) and len(role_names) == 1
    ):
        raise HTTPException(status_code=403, detail="Protected Admin accounts cannot be deleted.")

    snapshot = {
        "email": user.email,
        "full_name": user.full_name,
        "roles": [r.value for r in role_names],
    }

    await revoke_user_sessions(user_id)

    # Capture student identity BEFORE deleting the Student row.
    student_roll = None
    student_email = user.email.strip().lower()

    if RoleName.STUDENT in role_names:
        student = (await db.execute(select(Student).where(Student.user_id == user.id))).scalar_one_or_none()

        if student is not None and student.roll_number:
            student_roll = student.roll_number.strip().upper()

        email_cleanup_statements = [
            "DELETE FROM one_on_one_slot_records WHERE lower(student_email) = :student_email",
            "DELETE FROM activity_point_submission_records WHERE lower(student_email) = :student_email",
            "DELETE FROM helpdesk_ticket_records WHERE lower(raised_by_email) = :student_email",
        ]

        for stmt_sql in email_cleanup_statements:
            await db.execute(
                sa_text(stmt_sql),
                {"student_email": student_email},
            )

        if student_roll:
            # Keep your existing student_cleanup_statements and loop here.
            student_roll = student.roll_number.strip().upper()

    # Clean up records identified by email.
    email_cleanup_statements = [
        "DELETE FROM one_on_one_slot_records WHERE lower(student_email) = :student_email",
        "DELETE FROM activity_point_submission_records WHERE lower(student_email) = :student_email",
        "DELETE FROM helpdesk_ticket_records WHERE lower(raised_by_email) = :student_email",
    ]

    for stmt_sql in email_cleanup_statements:
        await db.execute(
            sa_text(stmt_sql),
            {"student_email": student_email},
        )

    if student_roll:
        # Clean up denormalized records identified by roll number.
        student_cleanup_statements = [
            "DELETE FROM portal_examiner_evaluation_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM student_training_stage_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM student_profile_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM student_resume_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM portal_job_application_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM portal_interview_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM portal_offer_letter_records WHERE upper(student_roll) = :student_roll",
            "DELETE FROM portal_state_snapshots WHERE scope_key = :docs_key",
        ]

        params = {
            "student_roll": student_roll,
            "docs_key": f"STUDENT_DOCS::{student_roll}",
        }

        for stmt_sql in student_cleanup_statements:
            await db.execute(sa_text(stmt_sql), params)

    # Remove this student's entries from the shared global snapshot.
    # Preserve all shared configuration and all other students' records.
    global_snapshot = (
        await db.execute(
            select(PortalStateSnapshot)
            .where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
            .with_for_update()
        )
    ).scalar_one_or_none()

    if global_snapshot is not None:
        payload = dict(global_snapshot.payload) if isinstance(global_snapshot.payload, dict) else {}

        registrations = payload.get("registrations")
        if isinstance(registrations, list):
            payload["registrations"] = [
                registration
                for registration in registrations
                if not (
                    isinstance(registration, dict)
                    and str(registration.get("email", "")).strip().lower() == student_email
                )
            ]

        stages_by_roll = payload.get("trainingStagesByRoll")
        if isinstance(stages_by_roll, dict) and student_roll:
            payload["trainingStagesByRoll"] = {
                roll: stages
                for roll, stages in stages_by_roll.items()
                if str(roll).strip().upper() != student_roll
            }

        global_snapshot.payload = payload

    # Remove audit/configuration references to the deleted user.
    await db.execute(
        sa_text("UPDATE audit_logs SET actor_id = NULL WHERE actor_id = :uid"),
        {"uid": user_id},
    )
    await db.execute(
        sa_text("UPDATE configuration_settings SET updated_by = NULL WHERE updated_by = :uid"),
        {"uid": user_id},
    )
    await db.execute(
        sa_text("UPDATE user_roles SET assigned_by = NULL WHERE assigned_by = :uid"),
        {"uid": user_id},
    )

    # Student relational child records are removed through FK cascades.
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
            approval_status="",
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
        await _ensure_student_record(db, user)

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
            approval_status="PROFILE_REQUIRED",
            message=(
                "Your Google identity has been verified. Please complete your Student registration profile."
            ),
        )

    available_roles = [ur.role.name for ur in user.user_roles]

    if RoleName.STUDENT not in available_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google authentication is available only for student accounts.",
        )

    student = await _ensure_student_record(db, user)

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
        if user.approval_status == "REJECTED":
            return GooglePendingApprovalResponse(
                user_id=str(user.id),
                email=user.email,
                full_name=user.full_name,
                approval_status="REJECTED",
                message="Your registration was rejected by Placement Admin.",
            )

        if not _student_profile_is_complete(student) or not user.approval_status:
            return GooglePendingApprovalResponse(
                user_id=str(user.id),
                email=user.email,
                full_name=user.full_name,
                approval_status="PROFILE_REQUIRED",
                message="Your Google identity is verified. Please complete your Student registration and payment before Admin approval.",
            )

        return GooglePendingApprovalResponse(
            user_id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            approval_status=user.approval_status,
            message="Your registration is pending Placement Admin approval.",
        )

    if not user.is_active:
        return GooglePendingApprovalResponse(
            user_id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            approval_status="INACTIVE",
            message="Your account is inactive. Please contact Placement Admin.",
        )
    if not _student_profile_is_complete(student):
        return GooglePendingApprovalResponse(
            user_id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            approval_status="PROFILE_REQUIRED",
            message="Your account is approved. Please complete your Student profile before accessing the dashboard.",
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


@router.post(
    "/auth/google/complete-profile",
    response_model=AuthResponse | GooglePendingApprovalResponse,
)
async def complete_google_student_profile(
    payload: GoogleProfileCompletionRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse | GooglePendingApprovalResponse:
    """Complete a Google student's registration profile; issue a session only after approval."""

    claims = await run_in_threadpool(
        verify_google_credential,
        payload.credential,
    )

    email = claims["email"].strip().lower()
    google_sub = claims["sub"]
    validate_email_for_role(email, RoleName.STUDENT)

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
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No registered Google student account was found.",
        )

    available_roles = [ur.role.name for ur in user.user_roles]

    if RoleName.STUDENT not in available_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google profile completion is available only for student accounts.",
        )

    approval_status = str(user.approval_status).upper()

    if approval_status == "REJECTED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your registration was rejected by Placement Admin.",
        )

    if approval_status not in ("", "PENDING", "APPROVED"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is not eligible for profile completion.",
        )

    if approval_status == "APPROVED" and not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive. Please contact Placement Admin.",
        )

    if user.google_sub is None:
        user.google_sub = google_sub
        if isinstance(claims.get("picture"), str):
            user.avatar_url = claims["picture"][:512]
    elif user.google_sub != google_sub:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is linked to a different Google identity.",
        )

    student = await _ensure_student_record(
        db,
        user,
        payload.student_profile,
    )

    if not _student_profile_is_complete(student):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Student profile is incomplete.",
        )

    if approval_status in ("", "PENDING"):
        user.approval_status = "PENDING"

    await db.flush()

    if approval_status in ("", "PENDING"):
        await record_audit_event(
            db,
            actor_id=user.id,
            actor_role=RoleName.STUDENT.value,
            action="GOOGLE_STUDENT_PROFILE_COMPLETED",
            entity_type="Student",
            entity_id=str(student.id),
            after_state={
                "email": user.email,
                "auth_provider": "GOOGLE",
                "profile_completed": True,
                "approval_status": "PENDING",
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
                "Your Student profile has been submitted successfully. Please wait for Placement Admin approval."
            ),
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
        action="GOOGLE_STUDENT_PROFILE_COMPLETED",
        entity_type="Student",
        entity_id=str(student.id),
        after_state={
            "email": user.email,
            "auth_provider": "GOOGLE",
            "profile_completed": True,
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
    _: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN)),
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
