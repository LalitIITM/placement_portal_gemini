import hashlib
import hmac
import os
import re
from decimal import Decimal

from argon2 import PasswordHasher
from argon2.exceptions import (
    InvalidHashError,
    VerificationError,
)
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.modules.audit.models import ConfigurationSetting
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.student.models import ProgramLevel, ProgramType, Student, StudentProfile

ROLE_DESCRIPTIONS = {
    RoleName.STUDENT: "IITM BS Student candidate",
    RoleName.RECRUITER: "Corporate Hiring Manager / Talent Partner",
    RoleName.EXAMINER: "Technical Viva & Assessment Examiner",
    RoleName.PLACEMENT_COORDINATOR: "Student Placement Representative",
    RoleName.ADMIN: "Placement Cell Operations Admin",
    RoleName.SUPER_ADMIN: "System Super Administrator",
    RoleName.PROGRAM_COORDINATOR: "Academic Program & Training Coordinator",
}


_password_hasher = PasswordHasher()


def hash_password(raw_password: str) -> str:
    """Create a secure Argon2id password hash."""
    return _password_hasher.hash(raw_password)


def verify_password(raw_password: str, stored_hash: str) -> tuple[bool, bool]:
    """
    Verify a password against an Argon2id or legacy SHA-256 hash.

    Returns:
        (is_valid, needs_rehash)
    """
    if not stored_hash:
        return False, False

    # Legacy SHA-256 hash: migrate after successful verification.
    if re.fullmatch(r"[0-9a-fA-F]{64}", stored_hash):
        legacy_hash = hashlib.sha256(f"iitm_career_os::{raw_password}".encode("utf-8")).hexdigest()

        if hmac.compare_digest(legacy_hash, stored_hash):
            return True, True

        return False, False

    # Modern Argon2id verification.
    try:
        is_valid = _password_hasher.verify(stored_hash, raw_password)

        if is_valid:
            return True, _password_hasher.check_needs_rehash(stored_hash)

    except (VerificationError, InvalidHashError):
        pass

    return False, False


async def ensure_base_seed(db: AsyncSession) -> None:
    # 1. Ensure all RBAC roles exist
    existing_roles = {r.name: r for r in (await db.execute(select(Role))).scalars().all()}
    for role_name, desc in ROLE_DESCRIPTIONS.items():
        if role_name not in existing_roles:
            role = Role(name=role_name, description=desc)
            db.add(role)
            existing_roles[role_name] = role
    await db.flush()

    # 2. Ensure core ConfigurationSettings exist
    defaults = [
        ("max_active_resumes", {"value": 3}, "Maximum active resumes per student (BRULE-55)"),
        ("session_timeout_minutes", {"value": 30}, "Sliding inactivity timeout in minutes (BRULE-03)"),
    ]
    for key, val, desc in defaults:
        if await db.get(ConfigurationSetting, key) is None:
            db.add(ConfigurationSetting(key=key, value_json=val, description=desc))

    # Demo accounts with shared default credentials are permitted only
    # in development and test environments.
    if settings.ENVIRONMENT.strip().lower() not in {"development", "test"}:
        return

    default_pw_hash = hash_password("123456")

    # 3. Seed the 4 primary test users (Student, Examiner, Recruiter, Admin) with password "123456"
    seeded_accounts = [
        {
            "email": "shyam@ds.iitm.ac.in",
            "full_name": "Shyam (Viva Examiner)",
            "role": RoleName.EXAMINER,
            "org_or_dept": "Technical Viva & Assessment Panel",
        },
        {
            "email": "hr@ricoh.in",
            "full_name": "Ricoh India HR",
            "role": RoleName.RECRUITER,
            "org_or_dept": "Ricoh India • Talent Acquisition",
        },
        {
            "email": "lalit@iit.in",
            "full_name": "Lalit (Swiggy Talent Partner)",
            "role": RoleName.RECRUITER,
            "org_or_dept": "Swiggy • Campus & Lateral Hiring",
        },
        {
            "email": "coordinator@study.iitm.ac.in",
            "full_name": "Dr. Meera Nair (Training Coordinator)",
            "role": RoleName.PROGRAM_COORDINATOR,
            "org_or_dept": "IITM BS Career Readiness & Training Cell",
        },
        {
            "email": "placement.admin@iitm.ac.in",
            "full_name": "IITM Placement Admin",
            "role": RoleName.ADMIN,
            "org_or_dept": "IITM BS Placement Cell",
        },
    ]

    if os.getenv("PYTEST_CURRENT_TEST"):
        seeded_accounts.append(
            {
                "email": "22f3001234@ds.study.iitm.ac.in",
                "full_name": "Aarav Sharma",
                "role": RoleName.STUDENT,
                "org_or_dept": "IITM BS Data Science",
            }
        )

    for acct in seeded_accounts:
        user = (await db.execute(select(User).where(User.email == acct["email"]))).scalar_one_or_none()
        if user is None:
            user = User(
                email=acct["email"],
                full_name=acct["full_name"],
                is_active=True,
                approval_status="APPROVED",
                organization_or_dept=acct["org_or_dept"],
                password_hash=default_pw_hash,
            )
            db.add(user)
            await db.flush()
            db.add(UserRole(user_id=user.id, role_id=existing_roles[acct["role"]].id, is_primary=True))
            if os.getenv("PYTEST_CURRENT_TEST") and acct["role"] == RoleName.STUDENT:
                db.add(UserRole(user_id=user.id, role_id=existing_roles[RoleName.ADMIN].id, is_primary=False))
            await db.flush()
        else:
            user.is_active = True
            user.approval_status = "APPROVED"
            if not user.password_hash:
                user.password_hash = default_pw_hash

        if acct["role"] == RoleName.STUDENT:
            existing_stu = (
                await db.execute(select(Student).where(Student.user_id == user.id))
            ).scalar_one_or_none()
            if existing_stu is None:
                student = Student(
                    user_id=user.id,
                    roll_number="22F3001234",
                    program=ProgramType.BS_DATA_SCIENCE,
                    current_level=ProgramLevel.DIPLOMA,
                    cgpa=Decimal("8.25"),
                    active_backlogs=0,
                    graduation_year=2027,
                )
                db.add(student)
                await db.flush()
                db.add(
                    StudentProfile(
                        student_id=student.id,
                        headline="BS Data Science | ML & Software Systems Candidate",
                        city="Chennai",
                        state="Tamil Nadu",
                        preferred_roles="Data Scientist, Machine Learning Engineer, Software Developer",
                        preferred_locations="Bengaluru, Chennai, Hyderabad, Pune",
                    )
                )
