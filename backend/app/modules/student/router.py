import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.modules.audit.service import record_audit_event
from app.modules.iam.models import RoleName
from app.modules.iam.security import CurrentPrincipal, require_roles
from app.modules.student.models import (
    AcademicStanding,
    DegreeType,
    ProgramLevel,
    ProgramType,
    Resume,
    Student,
    StudentCategory,
    StudentExperience,
    StudentProfile,
    StudentProject,
    StudentSkill,
    WorkDomain,
)
from app.shared.database import get_db

router = APIRouter(prefix="/api/v1/students", tags=["Student Core"])

MAX_ACTIVE_RESUMES = 3


class StudentRegistrationIn(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    cgpa: Decimal = Field(..., ge=Decimal("0.00"), le=Decimal("10.00"))
    gender: str = Field(..., min_length=1, max_length=32)
    mobile_number: str = Field(..., min_length=8, max_length=24)
    personal_email: str = Field(..., min_length=5, max_length=255)
    state: str = Field(..., min_length=2, max_length=100)
    category: StudentCategory
    degree_type: DegreeType
    is_working_professional: bool = False
    years_of_experience: Optional[Decimal] = Field(None, ge=Decimal("0.0"), le=Decimal("50.0"))
    work_domain: Optional[WorkDomain] = None
    present_company: Optional[str] = Field(None, max_length=160)
    work_location: Optional[str] = Field(None, max_length=120)
    current_ctc_lpa: Optional[Decimal] = Field(None, ge=Decimal("0.0"), le=Decimal("500.0"))

    @model_validator(mode="after")
    def validate_working_professional_fields(self) -> "StudentRegistrationIn":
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


class ProfileUpdateIn(BaseModel):
    headline: Optional[str] = Field(None, max_length=200)
    bio: Optional[str] = None
    phone: Optional[str] = Field(None, max_length=24)
    city: Optional[str] = Field(None, max_length=100)
    state: Optional[str] = Field(None, max_length=100)
    github_url: Optional[str] = Field(None, max_length=255)
    linkedin_url: Optional[str] = Field(None, max_length=255)
    kaggle_url: Optional[str] = Field(None, max_length=255)
    portfolio_url: Optional[str] = Field(None, max_length=255)
    preferred_roles: Optional[str] = Field(None, max_length=255)
    preferred_locations: Optional[str] = Field(None, max_length=255)
    is_open_to_relocate: Optional[bool] = None


class MarksheetUploadIn(BaseModel):
    file_name: str = Field(..., min_length=1, max_length=255)
    file_size_bytes: int = Field(..., gt=0, le=5 * 1024 * 1024)
    cgpa: Optional[Decimal] = Field(None, ge=Decimal("0.00"), le=Decimal("10.00"))


class SkillIn(BaseModel):
    skill_name: str = Field(..., min_length=1, max_length=80)
    proficiency: str = Field("INTERMEDIATE", max_length=32)


class StudentProjectCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    description: str = Field(..., min_length=1)
    tech_stack: Optional[str] = Field(None, max_length=255)
    repo_url: Optional[str] = Field(None, max_length=255)
    live_url: Optional[str] = Field(None, max_length=255)
    start_date: Optional[date] = None
    end_date: Optional[date] = None

    @model_validator(mode="after")
    def validate_project(self) -> "StudentProjectCreateIn":
        if not self.title.strip() or not self.description.strip():
            raise ValueError("Project title and description cannot be blank.")

        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("Project end date cannot precede its start date.")

        return self


class StudentProjectUpdateIn(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=160)
    description: Optional[str] = Field(None, min_length=1)
    tech_stack: Optional[str] = Field(None, max_length=255)
    repo_url: Optional[str] = Field(None, max_length=255)
    live_url: Optional[str] = Field(None, max_length=255)
    start_date: Optional[date] = None
    end_date: Optional[date] = None

    @model_validator(mode="after")
    def validate_project_update(self) -> "StudentProjectUpdateIn":
        if not self.model_fields_set:
            raise ValueError("At least one project field must be supplied.")

        for field in ("title", "description"):
            if field in self.model_fields_set:
                value = getattr(self, field)
                if value is None or not value.strip():
                    raise ValueError(f"{field} cannot be blank.")

        return self


class StudentExperienceCreateIn(BaseModel):
    organization: str = Field(..., min_length=1, max_length=160)
    role_title: str = Field(..., min_length=1, max_length=160)
    experience_type: str = Field("INTERNSHIP", min_length=1, max_length=40)
    description: Optional[str] = None
    start_date: date
    end_date: Optional[date] = None
    is_current: bool = False

    @model_validator(mode="after")
    def validate_experience(self) -> "StudentExperienceCreateIn":
        if not self.organization.strip() or not self.role_title.strip():
            raise ValueError("Organization and role title cannot be blank.")

        if self.end_date and self.end_date < self.start_date:
            raise ValueError("Experience end date cannot precede its start date.")

        if self.is_current and self.end_date is not None:
            raise ValueError("A current experience cannot have an end date.")

        return self


class StudentExperienceUpdateIn(BaseModel):
    organization: Optional[str] = Field(None, min_length=1, max_length=160)
    role_title: Optional[str] = Field(None, min_length=1, max_length=160)
    experience_type: Optional[str] = Field(None, min_length=1, max_length=40)
    description: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_current: Optional[bool] = None

    @model_validator(mode="after")
    def validate_experience_update(self) -> "StudentExperienceUpdateIn":
        if not self.model_fields_set:
            raise ValueError("At least one experience field must be supplied.")

        for field in ("organization", "role_title", "experience_type", "start_date"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null.")

        for field in ("organization", "role_title", "experience_type"):
            value = getattr(self, field)
            if value is not None and not value.strip():
                raise ValueError(f"{field} cannot be blank.")

        return self


class ResumeCreateIn(BaseModel):
    label: str = Field(..., min_length=1, max_length=100)
    file_name: str = Field(..., min_length=1, max_length=255)
    file_size_bytes: int = Field(..., gt=0, le=5 * 1024 * 1024)
    is_default: bool = False


class ResumeOut(BaseModel):
    id: str
    label: str
    file_name: str
    file_size_bytes: int
    is_default: bool
    uploaded_at: datetime


class StudentWorkspaceOut(BaseModel):
    id: str
    roll_number: str
    full_name: str
    email: str
    program: ProgramType
    degree_type: DegreeType
    current_level: ProgramLevel
    cgpa: Decimal
    active_backlogs: int
    academic_standing: AcademicStanding
    is_placed: bool
    profile: dict
    skills: list[dict]
    resumes: list[ResumeOut]
    projects: list[dict]
    experiences: list[dict]


async def _get_or_create_student(db: AsyncSession, principal: CurrentPrincipal) -> Student:
    stmt = (
        select(Student)
        .options(
            selectinload(Student.profile),
            selectinload(Student.skills),
            selectinload(Student.resumes),
            selectinload(Student.projects),
            selectinload(Student.experiences),
        )
        .where(Student.user_id == principal.user.id)
    )

    student = (await db.execute(stmt)).scalar_one_or_none()

    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student profile has not been submitted yet.",
        )

    return student


def _serialize_workspace(student: Student, principal: CurrentPrincipal) -> StudentWorkspaceOut:
    p = student.profile
    active_resumes = [r for r in student.resumes if r.is_active]
    return StudentWorkspaceOut(
        id=str(student.id),
        roll_number=student.roll_number,
        full_name=principal.user.full_name,
        email=principal.user.email,
        program=student.program,
        degree_type=student.degree_type,
        current_level=student.current_level,
        cgpa=student.cgpa,
        active_backlogs=student.active_backlogs,
        academic_standing=student.academic_standing,
        is_placed=student.is_placed,
        profile={
            "headline": p.headline if p else None,
            "bio": p.bio if p else None,
            "gender": p.gender if p else None,
            "category": p.category.value if p else StudentCategory.GENERAL.value,
            "personal_email": p.personal_email if p else None,
            "phone": p.phone if p else None,
            "city": p.city if p else None,
            "state": p.state if p else None,
            "is_working_professional": p.is_working_professional if p else False,
            "years_of_experience": str(p.years_of_experience)
            if (p and p.years_of_experience is not None)
            else None,
            "work_domain": p.work_domain.value if (p and p.work_domain) else None,
            "present_company": p.present_company if p else None,
            "work_location": p.work_location if p else None,
            "current_ctc_lpa": str(p.current_ctc_lpa) if (p and p.current_ctc_lpa is not None) else None,
            "github_url": p.github_url if p else None,
            "linkedin_url": p.linkedin_url if p else None,
            "kaggle_url": p.kaggle_url if p else None,
            "portfolio_url": p.portfolio_url if p else None,
            "marksheet_file_name": p.marksheet_file_name if p else None,
            "marksheet_size_bytes": p.marksheet_size_bytes if p else None,
            "marksheet_uploaded_at": p.marksheet_uploaded_at.isoformat()
            if (p and p.marksheet_uploaded_at)
            else None,
            "preferred_roles": p.preferred_roles if p else None,
            "preferred_locations": p.preferred_locations if p else None,
            "is_open_to_relocate": p.is_open_to_relocate if p else True,
        },
        skills=[
            {
                "id": str(s.id),
                "skill_name": s.skill_name,
                "proficiency": s.proficiency,
                "is_verified": s.is_verified,
            }
            for s in student.skills
        ],
        projects=[
            {
                "id": str(project.id),
                "title": project.title,
                "description": project.description,
                "tech_stack": project.tech_stack,
                "repo_url": project.repo_url,
                "live_url": project.live_url,
                "start_date": (project.start_date.isoformat() if project.start_date else None),
                "end_date": (project.end_date.isoformat() if project.end_date else None),
            }
            for project in student.projects
        ],
        experiences=[
            {
                "id": str(experience.id),
                "organization": experience.organization,
                "role_title": experience.role_title,
                "experience_type": experience.experience_type,
                "description": experience.description,
                "start_date": (experience.start_date.isoformat() if experience.start_date else None),
                "end_date": (experience.end_date.isoformat() if experience.end_date else None),
                "is_current": experience.is_current,
            }
            for experience in student.experiences
        ],
        resumes=[
            ResumeOut(
                id=str(r.id),
                label=r.label,
                file_name=r.file_name,
                file_size_bytes=r.file_size_bytes,
                is_default=r.is_default,
                uploaded_at=r.uploaded_at,
            )
            for r in active_resumes
        ],
    )


@router.get("/me", response_model=StudentWorkspaceOut)
async def get_my_student_workspace(
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)
    return _serialize_workspace(student, principal)


@router.put("/me/registration", response_model=StudentWorkspaceOut)
async def submit_student_registration(
    payload: StudentRegistrationIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    """Captures complete student registration dossier including category, degree type & work experience."""
    student = await _get_or_create_student(db, principal)
    profile = student.profile
    if profile is None:
        profile = StudentProfile(student_id=student.id)
        db.add(profile)
        await db.flush()

    principal.user.full_name = payload.full_name.strip()
    student.cgpa = payload.cgpa
    student.degree_type = payload.degree_type

    profile.gender = payload.gender.strip()
    profile.phone = payload.mobile_number.strip()
    profile.personal_email = payload.personal_email.strip().lower()
    profile.state = payload.state.strip()
    profile.category = payload.category
    profile.is_working_professional = payload.is_working_professional
    if payload.is_working_professional:
        profile.years_of_experience = payload.years_of_experience
        profile.work_domain = payload.work_domain
        profile.present_company = payload.present_company.strip() if payload.present_company else None
        profile.work_location = payload.work_location.strip() if payload.work_location else None
        profile.current_ctc_lpa = payload.current_ctc_lpa
    else:
        profile.years_of_experience = None
        profile.work_domain = None
        profile.present_company = None
        profile.work_location = None
        profile.current_ctc_lpa = None

    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_REGISTRATION_SAVED",
        entity_type="Student",
        entity_id=str(student.id),
        after_state={
            "cgpa": str(student.cgpa),
            "category": profile.category.value,
            "degree_type": student.degree_type.value,
            "state": profile.state,
            "is_working_professional": profile.is_working_professional,
            "work_domain": profile.work_domain.value if profile.work_domain else None,
        },
        ip_address=request.client.host if request.client else None,
    )

    student = await _get_or_create_student(db, principal)
    return _serialize_workspace(student, principal)


@router.patch("/me/profile", response_model=StudentWorkspaceOut)
async def update_my_profile(
    payload: ProfileUpdateIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)
    profile = student.profile
    if profile is None:
        profile = StudentProfile(student_id=student.id)
        db.add(profile)
        await db.flush()

    updates = payload.model_dump(exclude_unset=True)
    before = {k: getattr(profile, k) for k in updates}
    for k, v in updates.items():
        setattr(profile, k, v)
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_PROFILE_UPDATED",
        entity_type="StudentProfile",
        entity_id=str(profile.id),
        before_state=before,
        after_state=updates,
        ip_address=request.client.host if request.client else None,
    )

    student = await _get_or_create_student(db, principal)
    return _serialize_workspace(student, principal)


@router.post("/me/marksheet", response_model=StudentWorkspaceOut)
async def upload_bs_marksheet(
    payload: MarksheetUploadIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    if not payload.file_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF marksheets (.pdf) are supported.")

    student = await _get_or_create_student(db, principal)
    profile = student.profile
    if profile is None:
        profile = StudentProfile(student_id=student.id)
        db.add(profile)
        await db.flush()

    profile.marksheet_file_name = payload.file_name
    profile.marksheet_size_bytes = payload.file_size_bytes
    profile.marksheet_uploaded_at = datetime.now(timezone.utc)
    if payload.cgpa is not None:
        student.cgpa = payload.cgpa
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="MARKSHEET_UPLOADED",
        entity_type="StudentProfile",
        entity_id=str(profile.id),
        after_state={
            "file_name": payload.file_name,
            "cgpa": str(student.cgpa),
        },
        ip_address=request.client.host if request.client else None,
    )

    student = await _get_or_create_student(db, principal)
    return _serialize_workspace(student, principal)


@router.post("/me/skills", response_model=StudentWorkspaceOut)
async def add_student_skill(
    payload: SkillIn,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)
    normalized = payload.skill_name.strip()
    if any(s.skill_name.lower() == normalized.lower() for s in student.skills):
        raise HTTPException(status_code=400, detail="Skill already exists on profile")

    db.add(StudentSkill(student_id=student.id, skill_name=normalized, proficiency=payload.proficiency))
    await db.flush()
    student = await _get_or_create_student(db, principal)
    return _serialize_workspace(student, principal)


def _project_audit_state(project: StudentProject) -> dict:
    return {
        "title": project.title,
        "description": project.description,
        "tech_stack": project.tech_stack,
        "repo_url": project.repo_url,
        "live_url": project.live_url,
        "start_date": project.start_date.isoformat() if project.start_date else None,
        "end_date": project.end_date.isoformat() if project.end_date else None,
    }


@router.post(
    "/me/projects",
    response_model=StudentWorkspaceOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_student_project(
    payload: StudentProjectCreateIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)

    project = StudentProject(
        student_id=student.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        tech_stack=payload.tech_stack.strip() or None if payload.tech_stack else None,
        repo_url=payload.repo_url.strip() or None if payload.repo_url else None,
        live_url=payload.live_url.strip() or None if payload.live_url else None,
        start_date=payload.start_date,
        end_date=payload.end_date,
    )

    student.projects.append(project)
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_PROJECT_CREATED",
        entity_type="StudentProject",
        entity_id=str(project.id),
        after_state=_project_audit_state(project),
        ip_address=request.client.host if request.client else None,
    )

    return _serialize_workspace(student, principal)


@router.patch(
    "/me/projects/{project_id}",
    response_model=StudentWorkspaceOut,
)
async def update_student_project(
    project_id: uuid.UUID,
    payload: StudentProjectUpdateIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)

    result = await db.execute(
        select(StudentProject).where(
            StudentProject.id == project_id,
            StudentProject.student_id == student.id,
        )
    )
    project = result.scalar_one_or_none()

    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found.",
        )

    updates = payload.model_dump(exclude_unset=True)

    new_start_date = updates.get("start_date", project.start_date)
    new_end_date = updates.get("end_date", project.end_date)

    if new_start_date and new_end_date and new_end_date < new_start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Project end date cannot precede its start date.",
        )

    before_state = _project_audit_state(project)

    for field, value in updates.items():
        if field in {"title", "description"}:
            value = value.strip()
        elif field in {"tech_stack", "repo_url", "live_url"}:
            value = value.strip() or None if value is not None else None

        setattr(project, field, value)

    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_PROJECT_UPDATED",
        entity_type="StudentProject",
        entity_id=str(project.id),
        before_state=before_state,
        after_state=_project_audit_state(project),
        ip_address=request.client.host if request.client else None,
    )

    return _serialize_workspace(student, principal)


@router.delete(
    "/me/projects/{project_id}",
    response_model=StudentWorkspaceOut,
)
async def delete_student_project(
    project_id: uuid.UUID,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)

    result = await db.execute(
        select(StudentProject).where(
            StudentProject.id == project_id,
            StudentProject.student_id == student.id,
        )
    )
    project = result.scalar_one_or_none()

    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found.",
        )

    before_state = _project_audit_state(project)
    project_id_str = str(project.id)

    await db.delete(project)
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_PROJECT_DELETED",
        entity_type="StudentProject",
        entity_id=project_id_str,
        before_state=before_state,
        ip_address=request.client.host if request.client else None,
    )

    # Reload the deleted relationship before serializing the workspace.
    db.expire(student, ["projects"])
    student = await _get_or_create_student(db, principal)

    return _serialize_workspace(student, principal)


def _experience_audit_state(experience: StudentExperience) -> dict:
    return {
        "organization": experience.organization,
        "role_title": experience.role_title,
        "experience_type": experience.experience_type,
        "description": experience.description,
        "start_date": experience.start_date.isoformat(),
        "end_date": (experience.end_date.isoformat() if experience.end_date else None),
        "is_current": experience.is_current,
    }


@router.post(
    "/me/experiences",
    response_model=StudentWorkspaceOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_student_experience(
    payload: StudentExperienceCreateIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)

    experience = StudentExperience(
        student_id=student.id,
        organization=payload.organization.strip(),
        role_title=payload.role_title.strip(),
        experience_type=payload.experience_type.strip(),
        description=payload.description.strip() or None if payload.description else None,
        start_date=payload.start_date,
        end_date=payload.end_date,
        is_current=payload.is_current,
    )

    student.experiences.append(experience)
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_EXPERIENCE_CREATED",
        entity_type="StudentExperience",
        entity_id=str(experience.id),
        after_state=_experience_audit_state(experience),
        ip_address=request.client.host if request.client else None,
    )

    return _serialize_workspace(student, principal)


@router.patch(
    "/me/experiences/{experience_id}",
    response_model=StudentWorkspaceOut,
)
async def update_student_experience(
    experience_id: uuid.UUID,
    payload: StudentExperienceUpdateIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)

    result = await db.execute(
        select(StudentExperience).where(
            StudentExperience.id == experience_id,
            StudentExperience.student_id == student.id,
        )
    )
    experience = result.scalar_one_or_none()

    if experience is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Experience not found.",
        )

    updates = payload.model_dump(exclude_unset=True)

    new_start_date = updates.get("start_date", experience.start_date)
    new_end_date = updates.get("end_date", experience.end_date)
    new_is_current = updates.get("is_current", experience.is_current)

    if new_end_date and new_end_date < new_start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Experience end date cannot precede its start date.",
        )

    if new_is_current and new_end_date is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="A current experience cannot have an end date.",
        )

    before_state = _experience_audit_state(experience)

    for field, value in updates.items():
        if field in {"organization", "role_title", "experience_type"}:
            value = value.strip()
        elif field == "description" and value is not None:
            value = value.strip() or None

        setattr(experience, field, value)

    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_EXPERIENCE_UPDATED",
        entity_type="StudentExperience",
        entity_id=str(experience.id),
        before_state=before_state,
        after_state=_experience_audit_state(experience),
        ip_address=request.client.host if request.client else None,
    )

    return _serialize_workspace(student, principal)


@router.delete(
    "/me/experiences/{experience_id}",
    response_model=StudentWorkspaceOut,
)
async def delete_student_experience(
    experience_id: uuid.UUID,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)

    result = await db.execute(
        select(StudentExperience).where(
            StudentExperience.id == experience_id,
            StudentExperience.student_id == student.id,
        )
    )
    experience = result.scalar_one_or_none()

    if experience is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Experience not found.",
        )

    before_state = _experience_audit_state(experience)
    experience_id_str = str(experience.id)

    await db.delete(experience)
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="STUDENT_EXPERIENCE_DELETED",
        entity_type="StudentExperience",
        entity_id=experience_id_str,
        before_state=before_state,
        ip_address=request.client.host if request.client else None,
    )

    db.expire(student, ["experiences"])
    student = await _get_or_create_student(db, principal)

    return _serialize_workspace(student, principal)


@router.post("/me/resumes", response_model=StudentWorkspaceOut, status_code=status.HTTP_201_CREATED)
async def upload_resume_metadata(
    payload: ResumeCreateIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    """Enforces BRULE-55: A student may maintain at most 3 active resumes."""
    student = await _get_or_create_student(db, principal)
    active_resumes = [r for r in student.resumes if r.is_active]

    if len(active_resumes) >= MAX_ACTIVE_RESUMES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"BRULE-55: Maximum of {MAX_ACTIVE_RESUMES} active resumes reached. Archive an existing resume first.",
        )

    if payload.is_default or not active_resumes:
        for r in active_resumes:
            r.is_default = False
        make_default = True
    else:
        make_default = False

    storage_key = f"resumes/{student.id}/{uuid.uuid4()}-{payload.file_name}"
    resume = Resume(
        student_id=student.id,
        label=payload.label,
        file_name=payload.file_name,
        storage_key=storage_key,
        file_size_bytes=payload.file_size_bytes,
        is_default=make_default,
        is_active=True,
    )
    db.add(resume)
    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="RESUME_UPLOADED",
        entity_type="Resume",
        entity_id=str(resume.id),
        after_state={"label": resume.label, "file_name": resume.file_name, "is_default": resume.is_default},
        ip_address=request.client.host if request.client else None,
    )

    student = await _get_or_create_student(db, principal)
    return _serialize_workspace(student, principal)


@router.delete("/me/resumes/{resume_id}", response_model=StudentWorkspaceOut)
async def archive_resume(
    resume_id: uuid.UUID,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> StudentWorkspaceOut:
    student = await _get_or_create_student(db, principal)
    target = next((r for r in student.resumes if r.id == resume_id and r.is_active), None)
    if target is None:
        raise HTTPException(status_code=404, detail="Active resume not found")

    target.is_active = False
    was_default = target.is_default
    target.is_default = False

    remaining = [r for r in student.resumes if r.is_active and r.id != resume_id]
    if was_default and remaining:
        remaining[0].is_default = True

    await db.flush()

    await record_audit_event(
        db,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        action="RESUME_ARCHIVED",
        entity_type="Resume",
        entity_id=str(target.id),
        before_state={"is_active": True, "label": target.label},
        after_state={"is_active": False},
        ip_address=request.client.host if request.client else None,
    )

    student = await _get_or_create_student(db, principal)
    return _serialize_workspace(student, principal)


@router.get("/admin/{user_id}/dossier")
@router.get("/dossier/{user_id}")
async def get_admin_student_dossier(
    user_id: str,
    email: Optional[str] = None,
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.ADMIN,
            RoleName.RECRUITER,
            RoleName.EXAMINER,
            RoleName.PLACEMENT_COORDINATOR,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Role-authorized student dossier using canonical Student tables and retained resume/document records."""
    from sqlalchemy import func as sql_func

    from app.modules.iam.models import User
    from app.modules.portal_state.models import (
        OneOnOneSlotRecordModel,
        PortalExaminerEvaluationRecord,
        PortalStateSnapshot,
        StudentResumeRecord,
    )
    from app.modules.recruitment.models import JobApplication, JobPosting

    ref_clean = user_id.strip()
    user = None
    try:
        parsed_uid = uuid.UUID(ref_clean)
        user = (await db.execute(select(User).where(User.id == parsed_uid))).scalar_one_or_none()
    except ValueError:
        user = None

    if user is None and email:
        user = (
            await db.execute(select(User).where(sql_func.lower(User.email) == email.strip().lower()))
        ).scalar_one_or_none()

    if user is None and "@" in ref_clean:
        user = (
            await db.execute(select(User).where(sql_func.lower(User.email) == ref_clean.lower()))
        ).scalar_one_or_none()

    requested_roll = None
    if user is None and ref_clean and "@" not in ref_clean:
        requested_roll = ref_clean.upper()
        student = (
            await db.execute(select(Student).where(sql_func.upper(Student.roll_number) == requested_roll))
        ).scalar_one_or_none()
        if student is not None:
            user = await db.get(User, student.user_id)

    student_stmt = select(Student).options(
        selectinload(Student.profile),
        selectinload(Student.skills),
        selectinload(Student.projects),
        selectinload(Student.experiences),
        selectinload(Student.resumes),
    )
    if user:
        student_stmt = student_stmt.where(Student.user_id == user.id)
    elif requested_roll:
        student_stmt = student_stmt.where(sql_func.upper(Student.roll_number) == requested_roll)
    else:
        student_stmt = None
    student = (await db.execute(student_stmt)).scalar_one_or_none() if student_stmt is not None else None

    # A dossier requires a canonical Student linked to a User.
    # Legacy profile records cannot independently establish student identity.
    if user is None or student is None:
        raise HTTPException(status_code=404, detail="Student dossier not found")

    roll_key = student.roll_number.strip().upper()
    resolved_email = user.email.strip().lower()

    if principal.active_role == RoleName.RECRUITER:
        application_id = None
        if student is not None:
            application_id = (
                await db.execute(
                    select(JobApplication.id)
                    .join(JobPosting, JobApplication.job_id == JobPosting.id)
                    .where(
                        JobApplication.student_id == student.id,
                        JobPosting.created_by == principal.user.id,
                    )
                    .limit(1)
                )
            ).scalar_one_or_none()

        if application_id is None:
            raise HTTPException(status_code=404, detail="Student dossier not found")

    elif principal.active_role == RoleName.EXAMINER:
        examiner_email = principal.user.email.strip().lower()
        assigned_slot_id = (
            await db.execute(
                select(OneOnOneSlotRecordModel.id)
                .where(
                    sql_func.lower(OneOnOneSlotRecordModel.instructor_email) == examiner_email,
                    sql_func.lower(OneOnOneSlotRecordModel.student_email) == resolved_email.strip().lower(),
                )
                .limit(1)
            )
        ).scalar_one_or_none()
        assigned_evaluation_id = (
            await db.execute(
                select(PortalExaminerEvaluationRecord.id)
                .where(
                    sql_func.lower(PortalExaminerEvaluationRecord.examiner_email) == examiner_email,
                    sql_func.upper(PortalExaminerEvaluationRecord.student_roll) == roll_key,
                )
                .limit(1)
            )
        ).scalar_one_or_none()

        if assigned_slot_id is None and assigned_evaluation_id is None:
            raise HTTPException(status_code=404, detail="Student dossier not found")

    resume_recs = (
        (
            await db.execute(
                select(StudentResumeRecord).where(
                    sql_func.upper(StudentResumeRecord.student_roll) == roll_key
                )
            )
        )
        .scalars()
        .all()
    )

    roll_docs_row = (
        await db.execute(
            select(PortalStateSnapshot).where(
                sql_func.upper(PortalStateSnapshot.scope_key) == f"STUDENT_DOCS::{roll_key}"
            )
        )
    ).scalar_one_or_none()

    global_snap_row = (
        await db.execute(
            select(PortalStateSnapshot).where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
        )
    ).scalar_one_or_none()

    snap_reg: dict = {}
    if global_snap_row and isinstance(global_snap_row.payload, dict):
        for r_item in global_snap_row.payload.get("registrations") or []:
            if isinstance(r_item, dict) and str(r_item.get("email", "")).lower() == resolved_email.lower():
                snap_reg = r_item
                break

    docs_payload = (
        roll_docs_row.payload if (roll_docs_row and isinstance(roll_docs_row.payload, dict)) else {}
    )
    marksheet_doc = docs_payload.get("marksheet")
    if not isinstance(marksheet_doc, dict):
        marksheet_doc = {}
    snap_resumes = docs_payload.get("resumes")
    if not isinstance(snap_resumes, list):
        snap_resumes = []

    marksheet_drive_url = (
        marksheet_doc.get("driveUrl")
        or marksheet_doc.get("drive_url")
        or marksheet_doc.get("url")
        or snap_reg.get("scorecardDriveUrl")
    )
    marksheet_title = (
        marksheet_doc.get("fileName")
        or marksheet_doc.get("title")
        or ("Official IITM BS Scorecard (Google Drive)" if marksheet_drive_url else None)
    )
    marksheet_uploaded_at = marksheet_doc.get("uploadedAt") or marksheet_doc.get("updatedAt")

    p = student.profile if student else None
    active_resumes = [r for r in student.resumes if r.is_active] if student else []

    merged_resumes: list[dict] = []
    seen_ids: set[str] = set()

    for r in active_resumes:
        rid = str(r.id)
        seen_ids.add(rid)
        merged_resumes.append(
            {
                "id": rid,
                "label": r.label,
                "file_name": r.file_name,
                "file_size_bytes": r.file_size_bytes,
                "drive_url": None,
                "is_default": r.is_default,
                "uploaded_at": r.uploaded_at.isoformat() if r.uploaded_at else None,
            }
        )

    for rr in resume_recs:
        seen_ids.add(rr.id)
        merged_resumes.append(
            {
                "id": rr.id,
                "label": f"{rr.title} ({rr.target_role})" if rr.target_role else rr.title,
                "file_name": rr.title,
                "file_size_bytes": 0,
                "file_size_label": rr.file_size,
                "drive_url": rr.drive_url,
                "is_default": rr.is_primary,
                "uploaded_at": rr.updated_at_label,
            }
        )

    for idx, sr in enumerate(snap_resumes):
        if not isinstance(sr, dict):
            continue
        rid = str(sr.get("id") or f"snap-res-{idx}")
        if rid in seen_ids:
            continue
        seen_ids.add(rid)
        merged_resumes.append(
            {
                "id": rid,
                "label": sr.get("title") or sr.get("targetRole") or f"Resume #{idx + 1}",
                "file_name": sr.get("title") or sr.get("fileName") or "Drive Resume",
                "file_size_bytes": 0,
                "file_size_label": sr.get("fileSize") or "Google Drive PDF",
                "drive_url": sr.get("driveUrl") or sr.get("drive_url") or sr.get("url"),
                "is_default": bool(sr.get("isPrimary") or sr.get("isDefault") or idx == 0),
                "uploaded_at": sr.get("updatedAtLabel") or sr.get("uploadedAt") or "Synced",
            }
        )

    merged_skills = []
    if student and student.skills:
        p = student.profile
        merged_skills = [
            {
                "id": str(s.id),
                "skill_name": s.skill_name,
                "proficiency": s.proficiency,
                "is_verified": s.is_verified,
            }
            for s in student.skills
        ]

    dossier = {
        "user_id": str(user.id),
        "student_id": str(student.id),
        "full_name": user.full_name,
        "email": resolved_email,
        "approval_status": user.approval_status,
        "organization_or_dept": user.organization_or_dept,
        "has_student_record": True,
        "roll_number": student.roll_number,
        "program": student.program.value,
        "degree_type": student.degree_type.value,
        "current_level": student.current_level.value,
        "cgpa": str(student.cgpa),
        "active_backlogs": student.active_backlogs,
        "academic_standing": ("SUSPENDED" if student.is_suspended else student.academic_standing.value),
        "is_placed": student.is_placed,
        "applying_track": student.applying_track.value if student.applying_track else None,
        "target_domain": student.target_domain.value if student.target_domain else None,
        "is_suspended": student.is_suspended,
        "no_show_count": student.no_show_count,
        "profile": {
            "headline": p.headline if p else None,
            "bio": p.bio if p else None,
            "gender": p.gender if p else None,
            "category": p.category.value if p else "GENERAL",
            "personal_email": p.personal_email if p else None,
            "phone": p.phone if p else None,
            "city": p.city if p else None,
            "state": p.state if p else None,
            "is_working_professional": p.is_working_professional if p else False,
            "years_of_experience": (
                str(p.years_of_experience) if p and p.years_of_experience is not None else None
            ),
            "work_domain": (p.work_domain.value if p and p.work_domain else None),
            "present_company": p.present_company if p else None,
            "work_location": p.work_location if p else None,
            "current_ctc_lpa": (str(p.current_ctc_lpa) if p and p.current_ctc_lpa is not None else None),
            "github_url": p.github_url if p else None,
            "linkedin_url": p.linkedin_url if p else None,
            "kaggle_url": p.kaggle_url if p else None,
            "portfolio_url": p.portfolio_url if p else None,
            "marksheet_file_name": (p.marksheet_file_name if p else None) or marksheet_title,
            "marksheet_drive_url": marksheet_drive_url,
            "marksheet_size_bytes": p.marksheet_size_bytes if p else None,
            "marksheet_uploaded_at": (
                p.marksheet_uploaded_at.isoformat()
                if p and p.marksheet_uploaded_at
                else marksheet_uploaded_at
            ),
            "preferred_roles": p.preferred_roles if p else None,
            "preferred_locations": p.preferred_locations if p else None,
            "is_open_to_relocate": p.is_open_to_relocate if p else True,
        },
        "skills": merged_skills,
        "projects": [
            {
                "id": str(pr.id),
                "title": pr.title,
                "description": pr.description,
                "tech_stack": pr.tech_stack,
                "repo_url": pr.repo_url,
                "live_url": pr.live_url,
            }
            for pr in student.projects
        ],
        "experiences": [
            {
                "id": str(ex.id),
                "organization": ex.organization,
                "role_title": ex.role_title,
                "experience_type": ex.experience_type,
                "description": ex.description,
                "is_current": ex.is_current,
            }
            for ex in student.experiences
        ],
        "resumes": merged_resumes,
    }
    if principal.active_role == RoleName.RECRUITER:
        profile_fields = {
            "headline",
            "bio",
            "github_url",
            "linkedin_url",
            "kaggle_url",
            "portfolio_url",
            "preferred_roles",
            "preferred_locations",
        }
        dossier["profile"] = {
            key: value for key, value in dossier["profile"].items() if key in profile_fields
        }
        dossier["resumes"] = [
            {key: value for key, value in resume.items() if key not in {"drive_url", "url"}}
            for resume in dossier["resumes"]
        ]
        return {
            key: dossier[key]
            for key in (
                "full_name",
                "roll_number",
                "program",
                "degree_type",
                "current_level",
                "cgpa",
                "active_backlogs",
                "academic_standing",
                "is_placed",
                "applying_track",
                "target_domain",
                "profile",
                "skills",
                "projects",
                "experiences",
                "resumes",
            )
        }
    if principal.active_role == RoleName.EXAMINER:
        profile_fields = {"headline", "bio"}
        dossier["profile"] = {
            key: value for key, value in dossier["profile"].items() if key in profile_fields
        }
        return {
            key: dossier[key]
            for key in (
                "full_name",
                "roll_number",
                "program",
                "degree_type",
                "current_level",
                "cgpa",
                "active_backlogs",
                "academic_standing",
                "profile",
                "skills",
                "projects",
                "experiences",
            )
        }
    return dossier
