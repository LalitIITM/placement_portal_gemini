import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.audit.service import record_audit_event
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.iam.security import CurrentPrincipal, get_current_principal, require_roles
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    HelpdeskTicketRecord,
    OneOnOneSlotRecordModel,
    PortalExaminerEvaluationRecord,
    PortalInterviewRecord,
    PortalJobApplicationRecord,
    PortalOfferLetterRecord,
    PortalStateSnapshot,
    StudentProfileRecord,
    StudentResumeRecord,
    StudentTrainingStageRecord,
)
from app.modules.student.models import Student
from app.shared.database import get_db

router = APIRouter(prefix="/api/v1/portal-state", tags=["Portal Persistence"])

DEFAULT_STAGE_ROWS = [
    {
        "stage_id": "L1-S1",
        "level": 1,
        "stage_num": 1,
        "title": "Placement Prep",
        "description": "Video-based communication training",
        "evaluation_type": "MARKS",
        "max_marks": 20,
        "min_required": 14,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L1-S2",
        "level": 1,
        "stage_num": 2,
        "title": "Listening Comprehension I",
        "description": "Listen to audio and write a paragraph response via LMS",
        "evaluation_type": "MARKS",
        "max_marks": 20,
        "min_required": 14,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L1-S3",
        "level": 1,
        "stage_num": 3,
        "title": "Listening Comprehension II",
        "description": "Listen and speak to answer given questions",
        "evaluation_type": "MARKS",
        "max_marks": 20,
        "min_required": 14,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L1-S4",
        "level": 1,
        "stage_num": 4,
        "title": "Self-Introduction Video",
        "description": "Formally dressed video recording",
        "evaluation_type": "MARKS",
        "max_marks": 40,
        "min_required": 28,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L1-S5",
        "level": 1,
        "stage_num": 5,
        "title": "Email Writing",
        "description": "Write formal/professional corporate emails",
        "evaluation_type": "MARKS",
        "max_marks": 20,
        "min_required": 14,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L2-S1",
        "level": 2,
        "stage_num": 1,
        "title": "Behavioral Assessment",
        "description": "Scenario-based response & live training assessment",
        "evaluation_type": "MARKS",
        "max_marks": 20,
        "min_required": 14,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L2-S2",
        "level": 2,
        "stage_num": 2,
        "title": "Self-Paced Aptitude Test",
        "description": "Analytical, quantitative, and logical tests",
        "evaluation_type": "MARKS",
        "max_marks": 30,
        "min_required": 21,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L2-S3",
        "level": 2,
        "stage_num": 3,
        "title": "Project Presentation",
        "description": "Present a short-term project added in resume",
        "evaluation_type": "MARKS",
        "max_marks": 30,
        "min_required": 21,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L3-S1",
        "level": 3,
        "stage_num": 1,
        "title": "Technical Comprehensive Test",
        "description": "Test on syllabus and industry-based concepts",
        "evaluation_type": "MARKS",
        "max_marks": 25,
        "min_required": 15,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L3-S2",
        "level": 3,
        "stage_num": 2,
        "title": "Technical AI Mock Interview",
        "description": "Realistic, AI-evaluated interview simulation",
        "evaluation_type": "AI_MOCK",
        "max_marks": 0,
        "min_required": 0,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    },
    {
        "stage_id": "L3-S3",
        "level": 3,
        "stage_num": 3,
        "title": "1-on-1 Session with Examiner",
        "description": "Domain fundamentals, resume deep-dive & placement readiness",
        "evaluation_type": "ONE_ON_ONE",
        "max_marks": 0,
        "min_required": 0,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "No",
    },
]

DEMO_STAGE_OVERRIDES = {
    "L1-S1": (17, 1, "PASSED"),
    "L1-S2": (16, 1, "PASSED"),
    "L1-S3": (16, 2, "PASSED"),
    "L1-S4": (34, 1, "PASSED"),
    "L1-S5": (17, 1, "PASSED"),
    "L2-S1": (15, 1, "PASSED"),
    "L2-S2": (23, 1, "PASSED"),
    "L2-S3": (22, 1, "PASSED"),
    "L3-S1": (18, 1, "PASSED"),
    "L3-S2": (0, 1, "Hire"),
    "L3-S3": (0, 0, "No"),
}

DEFAULT_ACTIVITIES = []


class TrainingStageDTO(BaseModel):
    id: str
    level: int
    stageNum: int
    title: str
    description: str
    evaluationType: str
    maxMarks: int
    minRequired: int
    obtainedMarks: int
    attemptsUsed: int
    maxAttempts: int = 2
    statusText: str


class ActivitySubmissionDTO(BaseModel):
    id: str
    studentName: str
    studentEmail: str
    activityId: str
    evidenceFileName: str
    evidenceFileType: str
    evidenceFileSize: str
    proofUrl: Optional[str] = None
    completedDate: str
    reviewStatus: str
    reviewerNote: Optional[str] = None


class StudentProfileDTO(BaseModel):
    studentRoll: str
    fullName: str = ""
    iitmEmail: str = ""
    personalEmail: str = ""
    mobileNumber: str = ""
    cgpa: str = "8.20"
    activeBacklogs: int = 0
    programLevel: str = "BSC"
    degreeType: str = "STANDALONE"
    applyingTrack: str = "FULL_TIME"
    targetDomain: str = "DATA_SCIENCE"
    headline: str = ""
    githubUrl: str = ""
    linkedinUrl: str = ""
    kaggleUrl: str = ""
    portfolioUrl: str = ""
    skills: list[str] = Field(default_factory=list)
    projects: list[dict[str, Any]] = Field(default_factory=list)
    experiences: list[dict[str, Any]] = Field(default_factory=list)
    isSuspended: bool = False
    noShowCount: int = 0


class HelpdeskTicketDTO(BaseModel):
    id: str
    ticketNumber: str
    raisedByEmail: str
    raisedByName: str
    raisedByRole: str
    category: str = "PLACEMENT"
    priority: str = "MEDIUM"
    subject: str
    description: str
    status: str = "OPEN"
    assignedTo: Optional[str] = None
    escalationCount: int = 0
    comments: list[dict[str, Any]] = Field(default_factory=list)
    createdAt: Optional[str] = None


class PortalSyncPayload(BaseModel):
    studentRoll: str = Field(default="21F3001013")
    trainingStages: list[TrainingStageDTO] = Field(default_factory=list)
    activitySubmissions: list[ActivitySubmissionDTO] = Field(default_factory=list)
    studentProfile: Optional[StudentProfileDTO] = None
    helpdeskTickets: list[HelpdeskTicketDTO] = Field(default_factory=list)
    snapshot: dict[str, Any] = Field(default_factory=dict)


class DirectExaminerSlotDTO(BaseModel):
    student_email: Optional[str] = Field(None, max_length=255)
    student_roll_number: Optional[str] = Field(None, max_length=32)
    instructor_email: str = Field(..., min_length=3, max_length=255)
    date: str = Field(..., min_length=10, max_length=32)
    slot_time: str = Field(..., min_length=1, max_length=48)


class BulkExaminerSlotRequest(BaseModel):
    slots: list[DirectExaminerSlotDTO] = Field(
        ...,
        min_length=1,
        max_length=200,
    )


async def _ensure_roll_stages(db: AsyncSession, roll: str) -> list[StudentTrainingStageRecord]:
    normalized_roll = roll.strip().upper() or "21F3001013"
    rows = (
        (
            await db.execute(
                select(StudentTrainingStageRecord)
                .where(StudentTrainingStageRecord.student_roll == normalized_roll)
                .order_by(StudentTrainingStageRecord.level, StudentTrainingStageRecord.stage_num)
            )
        )
        .scalars()
        .all()
    )
    if not rows:
        is_demo_roll = normalized_roll in {"21F3001013", "22F3001234"}
        rows_to_insert = []
        for item in DEFAULT_STAGE_ROWS:
            row_data = dict(item)
            if is_demo_roll and item["stage_id"] in DEMO_STAGE_OVERRIDES:
                marks, attempts, st = DEMO_STAGE_OVERRIDES[item["stage_id"]]
                row_data["obtained_marks"] = marks
                row_data["attempts_used"] = attempts
                row_data["status_text"] = st
            rows_to_insert.append({"student_roll": normalized_roll, **row_data})
        stmt = (
            pg_insert(StudentTrainingStageRecord.__table__)
            .values(rows_to_insert)
            .on_conflict_do_nothing(constraint="uq_student_roll_stage_id")
        )
        await db.execute(stmt)
        await db.flush()
        rows = (
            (
                await db.execute(
                    select(StudentTrainingStageRecord)
                    .where(StudentTrainingStageRecord.student_roll == normalized_roll)
                    .order_by(StudentTrainingStageRecord.level, StudentTrainingStageRecord.stage_num)
                )
            )
            .scalars()
            .all()
        )
    return list(rows)


async def _ensure_activities(
    db: AsyncSession, roll: Optional[str] = None
) -> list[ActivityPointSubmissionRecord]:
    any_row = (await db.execute(select(ActivityPointSubmissionRecord).limit(1))).scalar_one_or_none()
    if any_row is None:
        for item in DEFAULT_ACTIVITIES:
            db.add(ActivityPointSubmissionRecord(**item))
        await db.flush()

    stmt = select(ActivityPointSubmissionRecord).order_by(ActivityPointSubmissionRecord.created_at.desc())
    if roll:
        prefix = f"{roll.strip().lower()}@"
        stmt = stmt.where(ActivityPointSubmissionRecord.student_email.ilike(f"{prefix}%"))

    rows = (await db.execute(stmt)).scalars().all()
    return list(rows)


async def _ensure_student_profile(db: AsyncSession, roll: str) -> StudentProfileRecord:
    normalized_roll = roll.strip().upper() or "21F3001013"
    prof = (
        await db.execute(
            select(StudentProfileRecord).where(StudentProfileRecord.student_roll == normalized_roll)
        )
    ).scalar_one_or_none()
    if prof is None:
        prof = StudentProfileRecord(
            student_roll=normalized_roll,
            full_name=normalized_roll,
            iitm_email=f"{normalized_roll.lower()}@ds.study.iitm.ac.in",
            cgpa="8.45" if normalized_roll in {"21F3001013", "22F3001234"} else "8.00",
            skills=["Python", "SQL", "FastAPI", "React", "Machine Learning"],
        )
        db.add(prof)
        await db.flush()
    return prof


@router.get("/sync", response_model=PortalSyncPayload)
async def get_portal_sync_alias(
    student_roll: str = "21F3001013",
    scope_student_only: bool = False,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> PortalSyncPayload:
    return await get_portal_bootstrap_state(
        student_roll=student_roll,
        scope_student_only=scope_student_only,
        principal=principal,
        db=db,
    )


@router.get("/bootstrap", response_model=PortalSyncPayload)
async def get_portal_bootstrap_state(
    student_roll: str = "21F3001013",
    scope_student_only: bool = False,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> PortalSyncPayload:
    """Hydrates roll-isolated stages, activities, profile, resumes, slots, evaluations, applications, offers, and helpdesk tickets from normalized PostgreSQL tables."""
    normalized_roll = student_roll.strip().upper() or "21F3001013"
    if principal.active_role == RoleName.STUDENT:
        own_roll = principal.user.email.split("@")[0].strip().upper()
        if own_roll:
            normalized_roll = own_roll
        scope_student_only = True
    stage_rows = await _ensure_roll_stages(db, normalized_roll)
    act_rows = await _ensure_activities(db, roll=normalized_roll if scope_student_only else None)
    profile_row = await _ensure_student_profile(db, normalized_roll)

    # Normalized resumes per student roll
    resume_rows = (
        (
            await db.execute(
                select(StudentResumeRecord)
                .where(StudentResumeRecord.student_roll == normalized_roll)
                .order_by(StudentResumeRecord.is_primary.desc(), StudentResumeRecord.created_at.desc())
            )
        )
        .scalars()
        .all()
    )

    slot_stmt = select(OneOnOneSlotRecordModel).order_by(OneOnOneSlotRecordModel.date.asc())

    if scope_student_only:
        slot_stmt = slot_stmt.where(
            OneOnOneSlotRecordModel.student_email.ilike(f"{normalized_roll.lower()}@%")
        )
    elif principal.active_role == RoleName.EXAMINER:
        examiner_email = principal.user.email.strip().lower()
        slot_stmt = slot_stmt.where(OneOnOneSlotRecordModel.instructor_email == examiner_email)

    slot_rows = (await db.execute(slot_stmt)).scalars().all()

    # Normalized examiner evaluations
    eval_stmt = select(PortalExaminerEvaluationRecord).order_by(
        PortalExaminerEvaluationRecord.created_at.desc()
    )

    if scope_student_only:
        eval_stmt = eval_stmt.where(PortalExaminerEvaluationRecord.student_roll == normalized_roll)
    elif principal.active_role == RoleName.EXAMINER:
        examiner_email = principal.user.email.strip().lower()
        eval_stmt = eval_stmt.where(PortalExaminerEvaluationRecord.examiner_email == examiner_email)

    eval_rows = (await db.execute(eval_stmt)).scalars().all()

    # Normalized ATS applications
    app_stmt = select(PortalJobApplicationRecord).order_by(PortalJobApplicationRecord.created_at.desc())
    app_rows = (await db.execute(app_stmt)).scalars().all()
    if scope_student_only:
        eval_stmt = eval_stmt.where(PortalExaminerEvaluationRecord.student_roll == normalized_roll)
    elif principal.active_role == RoleName.EXAMINER:
        examiner_email = principal.user.email.strip().lower()
        eval_stmt = eval_stmt.where(PortalExaminerEvaluationRecord.examiner_email == examiner_email)
    app_rows = (await db.execute(app_stmt)).scalars().all()

    # Normalized interviews & offers
    int_stmt = select(PortalInterviewRecord).order_by(PortalInterviewRecord.created_at.desc())
    offer_stmt = select(PortalOfferLetterRecord).order_by(PortalOfferLetterRecord.created_at.desc())
    if scope_student_only:
        int_stmt = int_stmt.where(PortalInterviewRecord.student_roll == normalized_roll)
        offer_stmt = offer_stmt.where(PortalOfferLetterRecord.student_roll == normalized_roll)
    interview_rows = (await db.execute(int_stmt)).scalars().all()
    offer_rows = (await db.execute(offer_stmt)).scalars().all()

    # Normalized helpdesk tickets
    ticket_stmt = select(HelpdeskTicketRecord).order_by(HelpdeskTicketRecord.created_at.desc())
    if scope_student_only:
        ticket_stmt = ticket_stmt.where(
            HelpdeskTicketRecord.raised_by_email.ilike(f"{normalized_roll.lower()}@%")
        )
    ticket_rows = (await db.execute(ticket_stmt)).scalars().all()

    # Supplementary snapshot fallback for legacy keys / marksheet
    global_snap_row = (
        await db.execute(
            select(PortalStateSnapshot).where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
        )
    ).scalar_one_or_none()
    global_payload = dict(global_snap_row.payload) if global_snap_row else {}
    global_payload.pop("resumes", None)
    global_payload.pop("marksheet", None)

    # Remove student-specific data from the shared snapshot.
    # These collections are rebuilt below from the authenticated student's records.
    for key in (
        "oneOnOneSlots",
        "evaluations",
        "applications",
        "interviews",
        "offers",
        "helpdeskTickets",
    ):
        global_payload.pop(key, None)
        # Students may see slot availability, but not another student's identity.
    if principal.active_role == RoleName.STUDENT:
        examiner_slots = global_payload.get("examinerSlots", [])
        if isinstance(examiner_slots, list):
            global_payload["examinerSlots"] = [
                {
                    key: value
                    for key, value in slot.items()
                    if key not in {"requestedByEmail", "requestedByName"}
                }
                if isinstance(slot, dict)
                else slot
                for slot in examiner_slots
            ]
    roll_docs_key = f"STUDENT_DOCS::{normalized_roll}"
    roll_docs_row = (
        await db.execute(select(PortalStateSnapshot).where(PortalStateSnapshot.scope_key == roll_docs_key))
    ).scalar_one_or_none()

    resumes_payload = [
        {
            "id": r.id,
            "title": r.title,
            "targetRole": r.target_role,
            "driveUrl": r.drive_url,
            "fileSize": r.file_size,
            "updatedAt": r.updated_at_label,
            "isPrimary": r.is_primary,
        }
        for r in resume_rows
    ]
    if not resumes_payload and roll_docs_row and isinstance(roll_docs_row.payload, dict):
        resumes_payload = roll_docs_row.payload.get("resumes", [])

    global_payload["resumes"] = resumes_payload
    global_payload["marksheet"] = (
        roll_docs_row.payload.get("marksheet")
        if roll_docs_row and isinstance(roll_docs_row.payload, dict)
        else None
    )

    if slot_rows:
        global_payload["oneOnOneSlots"] = [
            {
                "id": s.id,
                "studentEmail": s.student_email,
                "studentName": s.student_name,
                "date": s.date,
                "slotTime": s.slot_time,
                "instructor": s.instructor,
                "instructorEmail": s.instructor_email,
                "status": s.status,
                "instructorFeedback": s.instructor_feedback,
                "isPlacementReady": s.is_placement_ready,
                "programmingRating": s.programming_rating,
                "dataScienceRating": s.data_science_rating,
                "communicationRating": s.communication_rating,
                "remedialTasks": s.remedial_tasks or [],
                "completedAt": s.completed_at,
            }
            for s in slot_rows
        ]

    if eval_rows:
        global_payload["evaluations"] = [
            {
                "id": e.id,
                "studentRoll": e.student_roll,
                "examinerEmail": e.examiner_email,
                "skillsets": e.skillsets or [],
                "programmingRating": e.programming_rating,
                "dataScienceRating": e.data_science_rating,
                "communicationRating": e.communication_rating,
                "isPlacementReady": e.is_placement_ready,
                "performingExceptionallyGood": e.performing_exceptionally_good,
                "remedialTasks": e.remedial_tasks or [],
                "notes": e.notes,
                "evaluatedAt": e.evaluated_at,
            }
            for e in eval_rows
        ]

    if app_rows:
        global_payload["applications"] = [
            {
                "id": a.id,
                "jobId": a.job_id,
                "jobCode": a.job_code,
                "companyName": a.company_name,
                "jobTitle": a.job_title,
                "roleType": a.role_type,
                "studentRoll": a.student_roll,
                "studentName": a.student_name,
                "studentCgpa": a.student_cgpa,
                "resumeTitle": a.resume_title,
                "status": a.status,
                "appliedAt": a.applied_at,
            }
            for a in app_rows
        ]

    if interview_rows:
        global_payload["interviews"] = [
            {
                "id": i.id,
                "applicationId": i.application_id,
                "studentRoll": i.student_roll,
                "studentName": i.student_name,
                "companyName": i.company_name,
                "jobTitle": i.job_title,
                "roundNumber": i.round_number,
                "roundType": i.round_type,
                "mode": i.mode,
                "scheduledAt": i.scheduled_at,
                "meetingLink": i.meeting_link,
                "panelistName": i.panelist_name,
                "status": i.status,
                "notes": i.notes,
            }
            for i in interview_rows
        ]

    if offer_rows:
        global_payload["offers"] = [
            {
                "id": o.id,
                "offerCode": o.offer_code,
                "applicationId": o.application_id,
                "studentRoll": o.student_roll,
                "studentName": o.student_name,
                "companyName": o.company_name,
                "roleTitle": o.role_title,
                "roleType": o.role_type,
                "ctcLpa": o.ctc_lpa,
                "joiningDate": o.joining_date,
                "expiresAt": o.expires_at,
                "status": o.status,
                "remarks": o.remarks,
            }
            for o in offer_rows
        ]

    return PortalSyncPayload(
        studentRoll=normalized_roll,
        trainingStages=[
            TrainingStageDTO(
                id=r.stage_id,
                level=r.level,
                stageNum=r.stage_num,
                title=r.title,
                description=r.description,
                evaluationType=r.evaluation_type,
                maxMarks=r.max_marks,
                minRequired=r.min_required,
                obtainedMarks=r.obtained_marks,
                attemptsUsed=r.attempts_used,
                maxAttempts=r.max_attempts,
                statusText=r.status_text,
            )
            for r in stage_rows
        ],
        activitySubmissions=[
            ActivitySubmissionDTO(
                id=a.id,
                studentName=a.student_name,
                studentEmail=a.student_email,
                activityId=a.activity_id,
                evidenceFileName=a.evidence_file_name,
                evidenceFileType=a.evidence_file_type,
                evidenceFileSize=a.evidence_file_size,
                proofUrl=a.proof_url,
                completedDate=a.completed_date,
                reviewStatus=a.review_status,
                reviewerNote=a.reviewer_note,
            )
            for a in act_rows
        ],
        studentProfile=StudentProfileDTO(
            studentRoll=profile_row.student_roll,
            fullName=profile_row.full_name,
            iitmEmail=profile_row.iitm_email,
            personalEmail=profile_row.personal_email,
            mobileNumber=profile_row.mobile_number,
            cgpa=profile_row.cgpa,
            activeBacklogs=profile_row.active_backlogs,
            programLevel=profile_row.program_level,
            degreeType=profile_row.degree_type,
            applyingTrack=profile_row.applying_track,
            targetDomain=profile_row.target_domain,
            headline=profile_row.headline,
            githubUrl=profile_row.github_url,
            linkedinUrl=profile_row.linkedin_url,
            kaggleUrl=profile_row.kaggle_url,
            portfolioUrl=profile_row.portfolio_url,
            skills=profile_row.skills or [],
            projects=profile_row.projects or [],
            experiences=profile_row.experiences or [],
            isSuspended=profile_row.is_suspended,
            noShowCount=profile_row.no_show_count,
        ),
        helpdeskTickets=[
            HelpdeskTicketDTO(
                id=t.id,
                ticketNumber=t.ticket_number,
                raisedByEmail=t.raised_by_email,
                raisedByName=t.raised_by_name,
                raisedByRole=t.raised_by_role,
                category=t.category,
                priority=t.priority,
                subject=t.subject,
                description=t.description,
                status=t.status,
                assignedTo=t.assigned_to,
                escalationCount=t.escalation_count,
                comments=t.comments or [],
                createdAt=t.created_at.isoformat() if t.created_at else None,
            )
            for t in ticket_rows
        ],
        snapshot=global_payload,
    )


@router.put("/sync", response_model=dict[str, str])
async def sync_portal_state(
    payload: PortalSyncPayload,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    """Atomically persists stages, activities, profile, resumes, slots, evaluations, applications, interviews, offers, and helpdesk tickets into normalized PostgreSQL tables."""
    normalized_roll = payload.studentRoll.strip().upper() or "21F3001013"
    if principal.active_role == RoleName.STUDENT:
        own_roll = principal.user.email.split("@")[0].strip().upper()
        if own_roll and normalized_roll != own_roll:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Students may only synchronize their own roll-scoped state.",
            )

    # 1. Training stages (BRULE-09: max 2 attempts)
    if payload.trainingStages and principal.active_role in {
        RoleName.PROGRAM_COORDINATOR,
        RoleName.ADMIN,
        RoleName.SUPER_ADMIN,
    }:
        existing_stages = await _ensure_roll_stages(db, normalized_roll)
        stage_map = {s.stage_id: s for s in existing_stages}
        for st in payload.trainingStages:
            if st.attemptsUsed > 2:
                raise HTTPException(
                    status_code=409,
                    detail=f"Stage {st.id} exceeds maximum 2 attempts limit (BRULE-09).",
                )
            rec = stage_map.get(st.id)
            if rec:
                rec.obtained_marks = st.obtainedMarks
                rec.attempts_used = st.attemptsUsed
                rec.status_text = st.statusText

        # 2. Activity ledger submissions
    if payload.activitySubmissions:
        if principal.active_role == RoleName.STUDENT:
            for sub in payload.activitySubmissions:
                existing = await db.get(ActivityPointSubmissionRecord, sub.id)

                # Students cannot overwrite existing submissions or reviews.
                if existing:
                    continue

                await db.merge(
                    ActivityPointSubmissionRecord(
                        id=sub.id,
                        student_name=principal.user.full_name,
                        student_email=principal.user.email,
                        activity_id=sub.activityId,
                        evidence_file_name=sub.evidenceFileName,
                        evidence_file_type=sub.evidenceFileType,
                        evidence_file_size=sub.evidenceFileSize,
                        proof_url=sub.proofUrl,
                        completed_date=sub.completedDate,
                        review_status="PENDING_COORDINATOR",
                        reviewer_note=None,
                    )
                )

        elif principal.active_role in {
            RoleName.PROGRAM_COORDINATOR,
            RoleName.ADMIN,
            RoleName.SUPER_ADMIN,
        }:
            for sub in payload.activitySubmissions:
                await db.merge(
                    ActivityPointSubmissionRecord(
                        id=sub.id,
                        student_name=sub.studentName,
                        student_email=sub.studentEmail,
                        activity_id=sub.activityId,
                        evidence_file_name=sub.evidenceFileName,
                        evidence_file_type=sub.evidenceFileType,
                        evidence_file_size=sub.evidenceFileSize,
                        proof_url=sub.proofUrl,
                        completed_date=sub.completedDate,
                        review_status=sub.reviewStatus,
                        reviewer_note=sub.reviewerNote,
                    )
                )

    # 3. Student Career & Academic Profile
    if payload.studentProfile:
        p = payload.studentProfile

        if principal.active_role in {
            RoleName.STUDENT,
            RoleName.PROGRAM_COORDINATOR,
            RoleName.ADMIN,
            RoleName.SUPER_ADMIN,
        }:
            existing_profile = await db.get(StudentProfileRecord, normalized_roll)

            if principal.active_role == RoleName.STUDENT:
                # Preserve administrative fields against student tampering.
                is_suspended = existing_profile.is_suspended if existing_profile else False
                no_show_count = existing_profile.no_show_count if existing_profile else 0
                profile_email = principal.user.email
            else:
                is_suspended = p.isSuspended
                no_show_count = p.noShowCount
                profile_email = p.iitmEmail

            await db.merge(
                StudentProfileRecord(
                    student_roll=normalized_roll,
                    full_name=p.fullName,
                    iitm_email=profile_email,
                    personal_email=p.personalEmail,
                    mobile_number=p.mobileNumber,
                    cgpa=p.cgpa,
                    active_backlogs=p.activeBacklogs,
                    program_level=p.programLevel,
                    degree_type=p.degreeType,
                    applying_track=p.applyingTrack,
                    target_domain=p.targetDomain,
                    headline=p.headline,
                    github_url=p.githubUrl,
                    linkedin_url=p.linkedinUrl,
                    kaggle_url=p.kaggleUrl,
                    portfolio_url=p.portfolioUrl,
                    skills=p.skills,
                    projects=p.projects,
                    experiences=p.experiences,
                    is_suspended=is_suspended,
                    no_show_count=no_show_count,
                )
            )

    # 4. Helpdesk Tickets
    if payload.helpdeskTickets:
        staff_roles = {
            RoleName.PROGRAM_COORDINATOR,
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
            RoleName.SUPER_ADMIN,
        }

        is_student = principal.active_role == RoleName.STUDENT
        is_staff = principal.active_role in staff_roles

        if not (is_student or is_staff):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorised to manage helpdesk tickets.",
            )

        for t in payload.helpdeskTickets:
            existing = await db.get(HelpdeskTicketRecord, t.id)

            if existing is None:
                # A new ticket is always created under the authenticated identity.
                duplicate_number = (
                    await db.execute(
                        select(HelpdeskTicketRecord).where(
                            HelpdeskTicketRecord.ticket_number == t.ticketNumber
                        )
                    )
                ).scalar_one_or_none()

                if duplicate_number:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="This helpdesk ticket number already exists.",
                    )

                db.add(
                    HelpdeskTicketRecord(
                        id=t.id,
                        ticket_number=t.ticketNumber,
                        raised_by_email=principal.user.email,
                        raised_by_name=principal.user.full_name or principal.user.email,
                        raised_by_role=principal.active_role.value,
                        category=t.category,
                        priority=t.priority,
                        subject=t.subject,
                        description=t.description,
                        status="OPEN",
                        assigned_to=None,
                        escalation_count=0,
                        comments=[],
                    )
                )
                continue

            # Students may only modify tickets they created.
            if is_student and (
                existing.raised_by_email.strip().lower() != principal.user.email.strip().lower()
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorised to modify this ticket.",
                )

            # Allow only newly appended comments. Never trust client-supplied
            # comment authors, roles, or timestamps.
            old_comments = list(existing.comments or [])
            incoming_comments = t.comments or []

            new_comments = []
            if (
                len(incoming_comments) >= len(old_comments)
                and incoming_comments[: len(old_comments)] == old_comments
            ):
                for comment in incoming_comments[len(old_comments) :]:
                    if not isinstance(comment, dict):
                        continue

                    comment_text = str(comment.get("text", "")).strip()
                    if not comment_text:
                        continue

                    new_comments.append(
                        {
                            "author": principal.user.full_name or principal.user.email,
                            "role": principal.active_role.value,
                            "text": comment_text,
                            "createdAt": datetime.now(timezone.utc).isoformat(),
                        }
                    )

            existing.comments = old_comments + new_comments
            existing.subject = t.subject
            existing.description = t.description
            existing.category = t.category

            if is_staff:
                existing.priority = t.priority
                existing.status = t.status
                existing.assigned_to = t.assignedTo
                existing.escalation_count = max(0, t.escalationCount)

    if payload.snapshot:
        snap_copy = dict(payload.snapshot)
        roll_resumes = snap_copy.pop("resumes", None)
        roll_marksheet = snap_copy.pop("marksheet", None)
        slots_list = snap_copy.pop("oneOnOneSlots", None)
        evals_list = snap_copy.pop("evaluations", None)
        apps_list = snap_copy.pop("applications", None)
        interviews_list = snap_copy.pop("interviews", None)
        offers_list = snap_copy.pop("offers", None)
        helpdesk_tickets = snap_copy.pop("helpdeskTickets", None)

        # 5. Normalized Resumes per roll (BRULE-55: max 3 active resume versions)
        if isinstance(roll_resumes, list):
            if len(roll_resumes) > 3:
                raise HTTPException(
                    status_code=409,
                    detail="Students may maintain up to three active resume versions (BRULE-55).",
                )
            await db.execute(
                delete(StudentResumeRecord).where(StudentResumeRecord.student_roll == normalized_roll)
            )
            for r in roll_resumes:
                db.add(
                    StudentResumeRecord(
                        id=str(r.get("id")),
                        student_roll=normalized_roll,
                        title=str(r.get("title", "Resume")),
                        target_role=str(r.get("targetRole", "General")),
                        drive_url=str(r.get("driveUrl", "")),
                        file_size=str(r.get("fileSize", "0 KB")),
                        updated_at_label=str(r.get("updatedAt", "")),
                        is_primary=bool(r.get("isPrimary", False)),
                    )
                )

        # 6. Normalized 1-on-1 Evaluation Slots
        # These records are managed only by the dedicated booking,
        # approval and examiner-evaluation endpoints.
        # Ignore client-supplied oneOnOneSlots during generic state sync.

        # 7. Normalized Examiner Evaluations
        # Evaluation records are managed only by the dedicated
        # /training/examiner/evaluations endpoint.
        # Ignore client-supplied evaluations during generic state sync.

        # 8. Normalized ATS Job Applications (BRULE-49: placed full-time students locked from new applications)
        if isinstance(apps_list, list):
            accepted_ft_rolls: set[str] = set()
            accepted_offer_app_ids: set[str] = set()
            if isinstance(offers_list, list):
                for o in offers_list:
                    if (
                        str(o.get("status", "")).upper() in {"ACCEPTED", "OFFER_ACCEPTED"}
                        and str(o.get("roleType", "FULL_TIME")).upper() == "FULL_TIME"
                    ):
                        accepted_ft_rolls.add(str(o.get("studentRoll", "")).strip().upper())
                        accepted_offer_app_ids.add(str(o.get("applicationId", "")).strip())
            existing_accepted_offers = (
                (
                    await db.execute(
                        select(PortalOfferLetterRecord).where(
                            PortalOfferLetterRecord.status.in_(["ACCEPTED", "OFFER_ACCEPTED"]),
                            PortalOfferLetterRecord.role_type == "FULL_TIME",
                        )
                    )
                )
                .scalars()
                .all()
            )
            for eo in existing_accepted_offers:
                accepted_ft_rolls.add(eo.student_roll.strip().upper())
                accepted_offer_app_ids.add(eo.application_id.strip())

            for a in apps_list:
                s_roll = str(a.get("studentRoll", "")).strip().upper()
                a_id = str(a.get("id", "")).strip()
                a_status = str(a.get("status", "APPLIED")).upper()
                if (
                    s_roll in accepted_ft_rolls
                    and a_status == "APPLIED"
                    and a_id not in accepted_offer_app_ids
                ):
                    raise HTTPException(
                        status_code=409,
                        detail=f"Student {s_roll} already holds an accepted full-time offer and cannot submit new applications (BRULE-49).",
                    )
            for a in apps_list:
                await db.merge(
                    PortalJobApplicationRecord(
                        id=str(a.get("id")),
                        job_id=str(a.get("jobId", "")),
                        job_code=str(a.get("jobCode", "")),
                        company_name=str(a.get("companyName", "")),
                        job_title=str(a.get("jobTitle", "")),
                        role_type=str(a.get("roleType", "FULL_TIME")),
                        student_roll=str(a.get("studentRoll", "")).upper(),
                        student_name=str(a.get("studentName", "")),
                        student_cgpa=str(a.get("studentCgpa", "0.0")),
                        resume_title=str(a.get("resumeTitle", "")),
                        status=str(a.get("status", "APPLIED")),
                        applied_at=str(a.get("appliedAt", "")),
                    )
                )

        # 9. Normalized Interviews & Offers
        if isinstance(interviews_list, list):
            for i in interviews_list:
                await db.merge(
                    PortalInterviewRecord(
                        id=str(i.get("id")),
                        application_id=str(i.get("applicationId", "")),
                        student_roll=str(i.get("studentRoll", "")).upper(),
                        student_name=str(i.get("studentName", "")),
                        company_name=str(i.get("companyName", "")),
                        job_title=str(i.get("jobTitle", "")),
                        round_number=int(i.get("roundNumber", 1)),
                        round_type=str(i.get("roundType", "TECHNICAL_1")),
                        mode=str(i.get("mode", "ONLINE_MEET")),
                        scheduled_at=str(i.get("scheduledAt", "")),
                        meeting_link=str(i.get("meetingLink", "")),
                        panelist_name=str(i.get("panelistName", "")),
                        status=str(i.get("status", "SCHEDULED")),
                        notes=i.get("notes"),
                    )
                )

        if isinstance(offers_list, list):
            for o in offers_list:
                await db.merge(
                    PortalOfferLetterRecord(
                        id=str(o.get("id")),
                        offer_code=str(o.get("offerCode", o.get("id"))),
                        application_id=str(o.get("applicationId", "")),
                        student_roll=str(o.get("studentRoll", "")).upper(),
                        student_name=str(o.get("studentName", "")),
                        company_name=str(o.get("companyName", "")),
                        role_title=str(o.get("roleTitle", "")),
                        role_type=str(o.get("roleType", "FULL_TIME")),
                        ctc_lpa=float(o.get("ctcLpa", 0.0)),
                        joining_date=str(o.get("joiningDate", "")),
                        expires_at=str(o.get("expiresAt", "")),
                        status=str(o.get("status", "ISSUED")),
                        remarks=o.get("remarks"),
                    )
                )

        # 10. Per-roll scorecard metadata & global supplementary config
        roll_docs_key = f"STUDENT_DOCS::{normalized_roll}"
        roll_docs_row = (
            await db.execute(
                select(PortalStateSnapshot).where(PortalStateSnapshot.scope_key == roll_docs_key)
            )
        ).scalar_one_or_none()
        roll_docs_payload = {
            "resumes": roll_resumes if roll_resumes is not None else [],
            "marksheet": roll_marksheet,
        }
        if roll_docs_row is None:
            db.add(PortalStateSnapshot(scope_key=roll_docs_key, payload=roll_docs_payload))
        else:
            roll_docs_row.payload = roll_docs_payload

        snap_row = (
            await db.execute(
                select(PortalStateSnapshot)
                .where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
                .with_for_update()
            )
        ).scalar_one_or_none()

        # Only authorised staff may modify the shared examiner slot pool.
        staff_roles = {
            RoleName.PROGRAM_COORDINATOR,
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
            RoleName.SUPER_ADMIN,
        }

        existing_ex_slots = (
            snap_row.payload.get("examinerSlots", [])
            if snap_row and isinstance(snap_row.payload, dict)
            else []
        )

        incoming_ex_slots = snap_copy.get("examinerSlots")

        if principal.active_role not in staff_roles:
            # Preserve the authoritative pool; ignore client-supplied changes.
            if isinstance(existing_ex_slots, list):
                snap_copy["examinerSlots"] = existing_ex_slots
            else:
                snap_copy.pop("examinerSlots", None)

        elif isinstance(incoming_ex_slots, list):
            existing_by_id = {
                str(s.get("id")): s for s in existing_ex_slots if isinstance(s, dict) and s.get("id")
            }

            merged_ex_slots = []
            seen_ids = set()

            for inc in incoming_ex_slots:
                if not isinstance(inc, dict):
                    continue

                sid = str(inc.get("id", ""))
                seen_ids.add(sid)
                prev = existing_by_id.get(sid)

                if (
                    prev
                    and str(prev.get("status", "OPEN")).upper() in {"REQUESTED", "ALLOTTED"}
                    and prev.get("requestedByEmail")
                ):
                    prev_email = str(prev.get("requestedByEmail", "")).strip().lower()
                    inc_email = str(inc.get("requestedByEmail", "")).strip().lower()
                    inc_status = str(inc.get("status", "OPEN")).upper()

                    if inc_status in {"REQUESTED", "ALLOTTED"} and inc_email and inc_email != prev_email:
                        raise HTTPException(
                            status_code=409,
                            detail="This 1-on-1 slot has already been booked by another student.",
                        )

                    merged_ex_slots.append(prev)
                else:
                    merged_ex_slots.append(inc)

            for prev in existing_ex_slots:
                if isinstance(prev, dict) and str(prev.get("id", "")) not in seen_ids:
                    merged_ex_slots.append(prev)

            snap_copy["examinerSlots"] = merged_ex_slots

        if snap_row is None:
            db.add(PortalStateSnapshot(scope_key="GLOBAL_PORTAL_STATE", payload=snap_copy))
        else:
            snap_row.payload = snap_copy

    await db.flush()
    return {"status": "persisted", "student_roll": normalized_roll}


class BookExaminerSlotRequest(BaseModel):
    pass


@router.post("/examiner-slots/{slot_id}/book")
async def book_examiner_slot(
    slot_id: str,
    body: BookExaminerSlotRequest,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Atomically books an OPEN examiner slot for the authenticated student."""
    student_email = principal.user.email.strip()
    student_email_lower = student_email.lower()
    student_name = (principal.user.full_name or "").strip() or student_email.split("@")[0].upper()

    snap_row = (
        await db.execute(
            select(PortalStateSnapshot)
            .where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
            .with_for_update()
        )
    ).scalar_one_or_none()

    if snap_row is None or not isinstance(snap_row.payload, dict):
        raise HTTPException(status_code=404, detail="No examiner slot pool found.")

    payload = dict(snap_row.payload)
    slots = list(payload.get("examinerSlots") or [])

    # Enforce 1 active slot per student
    for s in slots:
        if (
            isinstance(s, dict)
            and str(s.get("requestedByEmail", "")).strip().lower() == student_email_lower
            and str(s.get("status", "")).upper() in {"REQUESTED", "ALLOTTED"}
        ):
            raise HTTPException(
                status_code=409,
                detail="You have already booked a 1-on-1 slot. Each student may select only 1 slot.",
            )

    target_idx = next(
        (i for i, s in enumerate(slots) if isinstance(s, dict) and str(s.get("id")) == slot_id),
        None,
    )
    if target_idx is None:
        raise HTTPException(status_code=404, detail="Selected slot no longer exists.")

    target = dict(slots[target_idx])
    if str(target.get("status", "OPEN")).upper() != "OPEN" or target.get("requestedByEmail"):
        raise HTTPException(
            status_code=409,
            detail="This slot was just booked by another student. Please choose another open slot.",
        )

    # Also check normalized OneOnOneSlotRecordModel table so an already-scheduled slot cannot be double-booked
    existing_scheduled = (
        (
            await db.execute(
                select(OneOnOneSlotRecordModel).where(
                    OneOnOneSlotRecordModel.date == str(target.get("date", "")).strip(),
                    OneOnOneSlotRecordModel.slot_time == str(target.get("slotTime", "")).strip(),
                    OneOnOneSlotRecordModel.instructor == str(target.get("instructor", "")).strip(),
                )
            )
        )
        .scalars()
        .first()
    )
    if existing_scheduled is not None:
        target["status"] = "ALLOTTED"
        target["requestedByEmail"] = existing_scheduled.student_email
        target["requestedByName"] = existing_scheduled.student_name
        slots[target_idx] = target
        payload["examinerSlots"] = slots
        snap_row.payload = payload
        await db.flush()
        raise HTTPException(
            status_code=409,
            detail="This slot is already allotted to another student. Please pick another open slot.",
        )

    target["status"] = "REQUESTED"
    target["requestedByEmail"] = student_email
    target["requestedByName"] = student_name
    slots[target_idx] = target
    payload["examinerSlots"] = slots
    snap_row.payload = payload
    await db.flush()
    # Return the student's own booking details, but hide other students' identities.
    safe_slots = [
        {key: value for key, value in slot.items() if key not in {"requestedByEmail", "requestedByName"}}
        if isinstance(slot, dict)
        else slot
        for slot in slots
    ]

    return {
        "status": "booked",
        "slot": target,
        "examinerSlots": safe_slots,
    }


@router.post("/examiner-slots/{slot_id}/approve")
async def approve_examiner_slot(
    slot_id: str,
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.PROGRAM_COORDINATOR,
            RoleName.ADMIN,
            RoleName.SUPER_ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Approve a student's requested examiner slot and create its normalized record."""

    # Lock the shared snapshot so concurrent approvals cannot allot the same slot.
    snap_row = (
        await db.execute(
            select(PortalStateSnapshot)
            .where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
            .with_for_update()
        )
    ).scalar_one_or_none()

    if snap_row is None or not isinstance(snap_row.payload, dict):
        raise HTTPException(
            status_code=404,
            detail="No examiner slot pool found.",
        )

    payload = dict(snap_row.payload)
    slots = list(payload.get("examinerSlots") or [])

    target_idx = next(
        (i for i, s in enumerate(slots) if isinstance(s, dict) and str(s.get("id")) == slot_id),
        None,
    )

    if target_idx is None:
        raise HTTPException(status_code=404, detail="Examiner slot not found.")

    target = dict(slots[target_idx])

    if str(target.get("status", "")).upper() != "REQUESTED":
        raise HTTPException(
            status_code=409,
            detail="Only requested slots can be approved.",
        )

    student_email = str(target.get("requestedByEmail") or "").strip().lower()
    student_name = str(target.get("requestedByName") or "").strip()
    instructor_email = str(target.get("instructorEmail") or "").strip().lower()

    if not student_email or not instructor_email:
        raise HTTPException(
            status_code=422,
            detail="Student and examiner email must be available before approval.",
        )

    date = str(target.get("date") or "").strip()
    slot_time = str(target.get("slotTime") or "").strip()
    instructor = str(target.get("instructor") or "").strip()

    if not all([date, slot_time, instructor]):
        raise HTTPException(
            status_code=422,
            detail="Slot date, time and examiner are required.",
        )

    # Prevent duplicate normalized records for this pool slot.
    existing_by_id = await db.get(OneOnOneSlotRecordModel, slot_id)

    if existing_by_id is not None:
        raise HTTPException(
            status_code=409,
            detail="A normalized record already exists for this slot.",
        )

    # Prevent the same examiner from being assigned to overlapping slot details.
    conflicting_slot = (
        (
            await db.execute(
                select(OneOnOneSlotRecordModel)
                .where(
                    OneOnOneSlotRecordModel.instructor_email == instructor_email,
                    OneOnOneSlotRecordModel.date == date,
                    OneOnOneSlotRecordModel.slot_time == slot_time,
                    OneOnOneSlotRecordModel.status.in_(["REQUESTED", "ALLOTTED", "SCHEDULED"]),
                )
                .with_for_update()
            )
        )
        .scalars()
        .first()
    )

    if conflicting_slot is not None:
        raise HTTPException(
            status_code=409,
            detail="This examiner already has a session assigned for that date and time.",
        )

    # Create the authoritative normalized record using the pool slot's ID.
    normalized_slot = OneOnOneSlotRecordModel(
        id=slot_id,
        student_email=student_email,
        student_name=student_name or student_email.split("@")[0].upper(),
        date=date,
        slot_time=slot_time,
        instructor=instructor,
        instructor_email=instructor_email,
        status="ALLOTTED",
    )

    db.add(normalized_slot)

    # Update the shared pool only after the normalized record is prepared.
    target["status"] = "ALLOTTED"
    slots[target_idx] = target
    payload["examinerSlots"] = slots
    snap_row.payload = payload

    await db.flush()

    return {
        "status": "approved",
        "slot": target,
    }


@router.post("/examiner-slots/bulk-allot")
async def bulk_allot_examiner_slots(
    request: BulkExaminerSlotRequest,
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.PROGRAM_COORDINATOR,
            RoleName.ADMIN,
            RoleName.SUPER_ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if str(principal.user.approval_status).upper() != "APPROVED":
        raise HTTPException(status_code=403, detail="Your account must be approved.")

    snapshot = (
        await db.execute(
            select(PortalStateSnapshot)
            .where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
            .with_for_update()
        )
    ).scalar_one_or_none()

    if snapshot is None:
        raise HTTPException(status_code=404, detail="Portal state snapshot not found.")

    planned = []
    seen_students = set()
    seen_examiner_slots = set()

    # Validate the complete batch before modifying any session records.
    for row_number, item in enumerate(request.slots, start=1):
        student_email = (item.student_email or "").strip().lower()
        student_roll = (item.student_roll_number or "").strip().upper()
        examiner_email = item.instructor_email.strip().lower()
        date_value = item.date.strip()
        slot_time = item.slot_time.strip()

        if not student_email and not student_roll:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: student email or roll number is required.",
            )

        try:
            parsed_date = datetime.strptime(date_value, "%Y-%m-%d")
            if parsed_date.strftime("%Y-%m-%d") != date_value:
                raise ValueError()
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: date must be YYYY-MM-DD.",
            )

        if not slot_time:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: slot time is required.",
            )

        student_stmt = select(Student, User).join(User, Student.user_id == User.id)

        if student_email and student_roll:
            student_stmt = student_stmt.where(
                User.email == student_email,
                Student.roll_number == student_roll,
            )
        elif student_email:
            student_stmt = student_stmt.where(User.email == student_email)
        else:
            student_stmt = student_stmt.where(Student.roll_number == student_roll)

        student_result = (await db.execute(student_stmt.with_for_update())).one_or_none()

        if student_result is None:
            raise HTTPException(
                status_code=404,
                detail=f"Row {row_number}: student not found, or email and roll number do not match.",
            )

        student, student_user = student_result

        if not student_user.is_active or str(student_user.approval_status).upper() != "APPROVED":
            raise HTTPException(
                status_code=403,
                detail=f"Row {row_number}: student account is inactive or not approved.",
            )

        has_student_role = (
            await db.execute(
                select(UserRole.id)
                .join(Role, Role.id == UserRole.role_id)
                .where(
                    UserRole.user_id == student_user.id,
                    Role.name == RoleName.STUDENT,
                )
                .limit(1)
            )
        ).scalar_one_or_none()

        if has_student_role is None:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: account does not have the STUDENT role.",
            )

        examiner = (
            await db.execute(
                select(User)
                .join(UserRole, UserRole.user_id == User.id)
                .join(Role, Role.id == UserRole.role_id)
                .where(
                    User.email == examiner_email,
                    Role.name == RoleName.EXAMINER,
                )
                .with_for_update()
            )
        ).scalar_one_or_none()

        if examiner is None:
            raise HTTPException(
                status_code=404,
                detail=f"Row {row_number}: registered examiner not found.",
            )

        if not examiner.is_active or str(examiner.approval_status).upper() != "APPROVED":
            raise HTTPException(
                status_code=403,
                detail=f"Row {row_number}: examiner account is inactive or not approved.",
            )

        normalized_student_email = student_user.email.strip().lower()
        normalized_examiner_email = examiner.email.strip().lower()

        if normalized_student_email in seen_students:
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: student appears more than once in this batch.",
            )

        examiner_key = (
            normalized_examiner_email,
            date_value,
            slot_time.casefold(),
        )

        if examiner_key in seen_examiner_slots:
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: duplicate examiner date/time in this batch.",
            )

        seen_students.add(normalized_student_email)
        seen_examiner_slots.add(examiner_key)

        existing_rows = (
            (
                await db.execute(
                    select(OneOnOneSlotRecordModel)
                    .where(
                        OneOnOneSlotRecordModel.student_email == student_user.email,
                        OneOnOneSlotRecordModel.status.in_(["REQUESTED", "ALLOTTED", "SCHEDULED"]),
                    )
                    .with_for_update()
                )
            )
            .scalars()
            .all()
        )

        if any(str(record.status).upper() in {"REQUESTED", "ALLOTTED"} for record in existing_rows):
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: student already has a requested or approved session.",
            )

        scheduled = [record for record in existing_rows if str(record.status).upper() == "SCHEDULED"]

        if len(scheduled) > 1:
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: student has multiple scheduled sessions. Resolve them first.",
            )

        existing = scheduled[0] if scheduled else None
        if existing is not None:
            existing_evaluation_id = (
                await db.execute(
                    select(PortalExaminerEvaluationRecord.id).where(
                        PortalExaminerEvaluationRecord.slot_id == existing.id
                    )
                )
            ).scalar_one_or_none()

            if existing_evaluation_id is not None:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Row {row_number}: this scheduled session already has "
                        "an evaluation and cannot be reassigned."
                    ),
                )

        conflicts = (
            (
                await db.execute(
                    select(OneOnOneSlotRecordModel)
                    .where(
                        OneOnOneSlotRecordModel.instructor_email == examiner.email,
                        OneOnOneSlotRecordModel.date == date_value,
                        OneOnOneSlotRecordModel.slot_time == slot_time,
                        OneOnOneSlotRecordModel.status.in_(["REQUESTED", "ALLOTTED", "SCHEDULED"]),
                    )
                    .with_for_update()
                )
            )
            .scalars()
            .all()
        )

        if any(conflict.id != (existing.id if existing else None) for conflict in conflicts):
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: examiner already has a session at this date and time.",
            )

        planned.append(
            {
                "existing": existing,
                "student_email": student_user.email,
                "student_name": student_user.full_name,
                "date": date_value,
                "slot_time": slot_time,
                "instructor": examiner.full_name,
                "instructor_email": examiner.email,
            }
        )

    # All rows passed validation. Now apply the batch.
    response_slots = []
    created_count = 0
    updated_count = 0

    for item in planned:
        slot = item["existing"]

        if slot is None:
            slot = OneOnOneSlotRecordModel(id=f"DIRECT-{uuid.uuid4().hex}")
            db.add(slot)
            created_count += 1
        else:
            updated_count += 1

            # Clear stale evaluation data before reassignment.
            slot.instructor_feedback = None
            slot.is_placement_ready = None
            slot.programming_rating = None
            slot.data_science_rating = None
            slot.communication_rating = None
            slot.remedial_tasks = []
            slot.completed_at = None

        slot.student_email = item["student_email"]
        slot.student_name = item["student_name"]
        slot.date = item["date"]
        slot.slot_time = item["slot_time"]
        slot.instructor = item["instructor"]
        slot.instructor_email = item["instructor_email"]
        slot.status = "SCHEDULED"

        response_slots.append(
            {
                "id": slot.id,
                "studentEmail": item["student_email"],
                "studentName": item["student_name"],
                "date": item["date"],
                "slotTime": item["slot_time"],
                "instructor": item["instructor"],
                "instructorEmail": item["instructor_email"],
                "status": "SCHEDULED",
            }
        )

    await db.flush()

    await record_audit_event(
        db,
        action="ONE_ON_ONE_SLOTS_BULK_ALLOTTED",
        entity_type="ONE_ON_ONE_SLOT_BULK",
        entity_id=str(uuid.uuid4()),
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        after_state={
            "created": created_count,
            "updated": updated_count,
            "slots": response_slots,
        },
    )

    return {
        "status": "allotted",
        "created": created_count,
        "updated": updated_count,
        "slots": response_slots,
    }


@router.get("/helpdesk", response_model=list[HelpdeskTicketDTO])
async def list_helpdesk_tickets(
    student_email: Optional[str] = None,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> list[HelpdeskTicketDTO]:
    stmt = select(HelpdeskTicketRecord).order_by(HelpdeskTicketRecord.created_at.desc())

    if principal.active_role == RoleName.STUDENT:
        # Never trust a student-supplied email filter.
        stmt = stmt.where(HelpdeskTicketRecord.raised_by_email == principal.user.email)
    elif principal.active_role in {
        RoleName.PROGRAM_COORDINATOR,
        RoleName.PLACEMENT_COORDINATOR,
        RoleName.ADMIN,
        RoleName.SUPER_ADMIN,
    }:
        # Staff may optionally filter by the ticket creator.
        if student_email:
            stmt = stmt.where(HelpdeskTicketRecord.raised_by_email.ilike(student_email.strip()))
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorised to view helpdesk tickets.",
        )

    rows = (await db.execute(stmt)).scalars().all()

    return [
        HelpdeskTicketDTO(
            id=t.id,
            ticketNumber=t.ticket_number,
            raisedByEmail=t.raised_by_email,
            raisedByName=t.raised_by_name,
            raisedByRole=t.raised_by_role,
            category=t.category,
            priority=t.priority,
            subject=t.subject,
            description=t.description,
            status=t.status,
            assignedTo=t.assigned_to,
            escalationCount=t.escalation_count,
            comments=t.comments or [],
            createdAt=t.created_at.isoformat() if t.created_at else None,
        )
        for t in rows
    ]


@router.post(
    "/helpdesk",
    response_model=HelpdeskTicketDTO,
    status_code=status.HTTP_201_CREATED,
)
async def create_helpdesk_ticket(
    ticket: HelpdeskTicketDTO,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> HelpdeskTicketDTO:
    if principal.active_role not in {
        RoleName.STUDENT,
        RoleName.PROGRAM_COORDINATOR,
        RoleName.PLACEMENT_COORDINATOR,
        RoleName.ADMIN,
        RoleName.SUPER_ADMIN,
    }:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorised to create helpdesk tickets.",
        )

    rec = HelpdeskTicketRecord(
        id=ticket.id,
        ticket_number=ticket.ticketNumber,
        raised_by_email=principal.user.email,
        raised_by_name=principal.user.full_name or principal.user.email,
        raised_by_role=principal.active_role.value,
        category=ticket.category,
        priority=ticket.priority,
        subject=ticket.subject,
        description=ticket.description,
        status="OPEN",
        assigned_to=None,
        escalation_count=0,
        comments=[],
    )

    db.add(rec)
    await db.flush()

    return HelpdeskTicketDTO(
        id=rec.id,
        ticketNumber=rec.ticket_number,
        raisedByEmail=rec.raised_by_email,
        raisedByName=rec.raised_by_name,
        raisedByRole=rec.raised_by_role,
        category=rec.category,
        priority=rec.priority,
        subject=rec.subject,
        description=rec.description,
        status=rec.status,
        assignedTo=rec.assigned_to,
        escalationCount=rec.escalation_count,
        comments=rec.comments,
        createdAt=rec.created_at.isoformat() if rec.created_at else None,
    )
