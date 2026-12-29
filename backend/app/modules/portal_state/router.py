import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import delete, false, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.modules.activities.models import (
    ActivityCatalogueItem,
    ActivityCatalogueVersion,
)
from app.modules.audit.service import record_audit_event
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.iam.security import CurrentPrincipal, get_current_principal, require_roles
from app.modules.placement.models import (
    InterviewMode,
    InterviewRoundType,
    InterviewStatus,
    OfferStatus,
)
from app.modules.placement.offer_policy import (
    BRULE35_CONFLICT_DETAIL,
    BRULE49_CONFLICT_DETAIL,
    decline_other_issued_full_time_offers,
    lock_student_for_placement_policy,
    student_has_other_accepted_offer,
    student_has_placement_lock,
)
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    HelpdeskTicketRecord,
    OneOnOneSlotRecordModel,
    PortalExaminerEvaluationRecord,
    PortalInterviewRecord,
    PortalJobApplicationRecord,
    PortalOfferLetterRecord,
    PortalStateSnapshot,
    StudentResumeRecord,
    StudentTrainingStageRecord,
)
from app.modules.portal_state.slot_times import overlaps_any, require_slot_time
from app.modules.portal_state.training_records import (
    StageResultIn,
    apply_stage_results,
    check_new_proof,
    stages_by_roll,
)
from app.modules.portal_state.viva_rules import list_viva_candidates, viva_booking_blockers
from app.modules.recruitment.models import (
    ApplicationStatus,
    JobApplication,
    JobPosting,
    JobStatus,
)
from app.modules.recruitment.router import (
    _get_student_readiness_context,
    evaluate_student_eligibility,
)
from app.modules.recruitment.status_transitions import (
    is_application_transition_allowed,
    is_interview_transition_allowed,
    is_offer_transition_allowed,
)
from app.modules.student.models import (
    DegreeType,
    ProgramLevel,
    ProgramType,
    Student,
    StudentApplyingTrack,
    StudentCategory,
    StudentProfile,
    StudentSkill,
    StudentTargetDomain,
    WorkDomain,
)
from app.modules.training.models import Course, SkillBadge
from app.modules.training.seed import mirror_question_bank
from app.shared.database import get_db

router = APIRouter(prefix="/api/v1/portal-state", tags=["Portal Persistence"])

GLOBAL_SNAPSHOT_KEYS = {
    "registrations",
    "jobs",
    "questionBank",
    "trainingStagesByRoll",
    "examinerSlots",
    "auditLogs",
}
SYNC_COMPATIBILITY_KEYS = {
    "evaluations",
    "oneOnOneSlots",
    "helpdeskTickets",
    "resumes",
    "marksheet",
    "applications",
    "interviews",
    "offers",
}

SNAPSHOT_ENTRY_FIELDS = {
    "registrations": {
        "id",
        "fullName",
        "email",
        "role",
        "orgOrDept",
        "status",
        "submittedAt",
        "reviewedBy",
        "paymentStatus",
        "studentProfileDetails",
        "examinerProfileDetails",
        "recruiterProfileDetails",
    },
    "jobs": {
        "id",
        "jobCode",
        "companyName",
        "title",
        "roleType",
        "domain",
        "location",
        "workMode",
        "compensation",
        "openingsCount",
        "applicationDeadline",
        "selectionRounds",
        "description",
        "jdText",
        "jdPdfName",
        "jdPdfDataUrl",
        "postedByEmail",
        "postedAt",
        "minCgpa",
        "maxBacklogs",
        "allowedLevels",
        "requireExaminerReady",
        "requiredSkillTags",
    },
    "questionBank": {"id", "domain", "track", "prompt", "options", "correctIndex"},
    "trainingStagesByRoll": {
        "id",
        "level",
        "stageNum",
        "title",
        "description",
        "evaluationType",
        "maxMarks",
        "minRequired",
        "obtainedMarks",
        "attemptsUsed",
        "maxAttempts",
        "statusText",
    },
    "examinerSlots": {
        "id",
        "date",
        "slotTime",
        "instructor",
        "instructorEmail",
        "status",
        "domain",
        "requestedByEmail",
        "requestedByName",
    },
    "auditLogs": {"id", "timestamp", "actor", "role", "action", "resource", "status"},
    "evaluations": {
        "id",
        "slotId",
        "studentRoll",
        "examinerEmail",
        "skillsets",
        "programmingRating",
        "dataScienceRating",
        "communicationRating",
        "isPlacementReady",
        "performingExceptionallyGood",
        "remedialTasks",
        "notes",
        "evaluatedAt",
    },
    "oneOnOneSlots": {
        "id",
        "studentEmail",
        "studentName",
        "date",
        "slotTime",
        "instructor",
        "instructorEmail",
        "status",
        "instructorFeedback",
        "isPlacementReady",
        "programmingRating",
        "dataScienceRating",
        "communicationRating",
        "remedialTasks",
        "completedAt",
    },
    "helpdeskTickets": {
        "id",
        "ticketNumber",
        "raisedByEmail",
        "raisedByName",
        "raisedByRole",
        "category",
        "priority",
        "subject",
        "description",
        "status",
        "assignedTo",
        "escalationCount",
        "comments",
        "createdAt",
    },
    "resumes": {"id", "title", "targetRole", "driveUrl", "fileSize", "updatedAt", "isPrimary"},
    "marksheet": {"fileName", "driveUrl", "fileSize", "cgpa", "uploadedAt"},
    "applications": {
        "id",
        "jobId",
        "jobCode",
        "companyName",
        "jobTitle",
        "roleType",
        "studentRoll",
        "studentName",
        "studentCgpa",
        "resumeTitle",
        "status",
        "appliedAt",
    },
    "interviews": {
        "id",
        "applicationId",
        "studentRoll",
        "studentName",
        "companyName",
        "jobTitle",
        "roundNumber",
        "roundType",
        "mode",
        "scheduledAt",
        "meetingLink",
        "panelistName",
        "status",
        "notes",
    },
    "offers": {
        "id",
        "offerCode",
        "applicationId",
        "studentRoll",
        "studentName",
        "companyName",
        "roleTitle",
        "roleType",
        "ctcLpa",
        "joiningDate",
        "expiresAt",
        "status",
        "remarks",
    },
}

REGISTRATION_PROFILE_FIELDS = {
    "studentProfileDetails": {
        "personalEmail",
        "mobileNumber",
        "cgpa",
        "activeBacklogs",
        "programLevel",
        "program",
        "degreeType",
        "applyingTrack",
        "targetDomain",
        "hasDiplomaDataScience",
        "hasDiplomaProgramming",
        "gender",
        "stateName",
        "category",
        "isWorkingProf",
        "yearsExp",
        "workDomain",
        "presentCompany",
        "workLocation",
        "currentCtc",
    },
    "examinerProfileDetails": {
        "mobileNumber",
        "category",
        "organization",
        "designation",
        "yearsExperience",
        "linkedinUrl",
        "portfolioOrScholarUrl",
        "evaluationDomain",
        "specializations",
        "weeklyVivaCapacity",
        "preferredTimeWindow",
        "cvDriveUrl",
        "coiAccepted",
    },
    "recruiterProfileDetails": {
        "mobileNumber",
        "companyName",
        "companyType",
        "companySize",
        "foundedYear",
        "companyWebsite",
        "companyLinkedinUrl",
        "cinOrGstNumber",
        "headquartersLocation",
        "hiringLocations",
        "workMode",
        "companyOverview",
        "designation",
        "linkedinUrl",
        "hiringMode",
        "targetRoles",
        "expectedHeadcount",
        "compensationRange",
        "policyAccepted",
    },
}


def _validate_snapshot_object(value: Any, allowed_fields: set[str], label: str) -> None:
    if not isinstance(value, dict):
        raise HTTPException(status_code=400, detail=f"{label} entries must be objects.")
    unknown_fields = set(value) - allowed_fields
    if unknown_fields:
        raise HTTPException(
            status_code=400,
            detail=f"{label} contains unsupported fields: {', '.join(sorted(unknown_fields))}.",
        )


def _validate_string_list(value: Any, label: str) -> None:
    if not isinstance(value, list) or any(not isinstance(item, str) for item in value):
        raise HTTPException(status_code=400, detail=f"{label} must be a list of strings.")


def _validate_snapshot_enums(key: str, entry: dict[str, Any]) -> None:
    allowed_values = {
        "registrations.role": {
            "STUDENT",
            "RECRUITER",
            "EXAMINER",
            "PLACEMENT_COORDINATOR",
            "ADMIN",
        },
        "registrations.status": {"PENDING", "APPROVED", "REJECTED", "WITHDRAWN"},
        "jobs.roleType": {"INTERNSHIP", "FULL_TIME"},
        "jobs.domain": {"DATA_SCIENCE", "SOFTWARE_DEVELOPMENT"},
        "jobs.workMode": {"HYBRID", "ONSITE", "REMOTE"},
        "questionBank.domain": {"DATA_SCIENCE", "SOFTWARE_DEVELOPMENT"},
        "questionBank.track": {"INTERNSHIP", "SOFTWARE_DEVELOPMENT"},
        "trainingStagesByRoll.evaluationType": {"MARKS", "AI_MOCK", "ONE_ON_ONE"},
        "examinerSlots.status": {"OPEN", "REQUESTED", "ALLOTTED"},
        "applications.roleType": {"INTERNSHIP", "FULL_TIME"},
        "applications.status": {
            "APPLIED",
            "SHORTLISTED",
            "INTERVIEW_SCHEDULED",
            "OFFERED",
            "OFFER_ACCEPTED",
            "REJECTED",
        },
        "interviews.roundType": {"TECHNICAL_1", "TECHNICAL_2", "MANAGERIAL", "HR_FINAL"},
        "interviews.mode": {"ONLINE_MEET", "IN_PERSON"},
        "interviews.status": {
            "SCHEDULED",
            "CONFIRMED",
            "PASSED",
            "FAILED",
            "NO_SHOW",
            "CANCELLED",
        },
        "offers.roleType": {"INTERNSHIP", "FULL_TIME"},
        "offers.status": {"ISSUED", "ACCEPTED", "DECLINED"},
        "helpdeskTickets.priority": {"LOW", "MEDIUM", "HIGH", "URGENT"},
        "helpdeskTickets.status": {
            "OPEN",
            "ASSIGNED",
            "IN_PROGRESS",
            "ESCALATED",
            "RESOLVED",
            "CLOSED",
        },
    }
    for field in entry:
        values = allowed_values.get(f"{key}.{field}")
        if values is not None and (not isinstance(entry[field], str) or entry[field] not in values):
            raise HTTPException(
                status_code=400,
                detail=f"{key}.{field} has an unsupported value.",
            )


def _validate_snapshot_entries(snapshot: dict[str, Any]) -> None:
    for key in GLOBAL_SNAPSHOT_KEYS | SYNC_COMPATIBILITY_KEYS:
        if key not in snapshot:
            continue
        value = snapshot[key]
        if key == "trainingStagesByRoll":
            if not isinstance(value, dict):
                raise HTTPException(status_code=400, detail="trainingStagesByRoll must be an object.")
            for roll, stages in value.items():
                if not isinstance(roll, str) or not isinstance(stages, list):
                    raise HTTPException(status_code=400, detail="Invalid trainingStagesByRoll entry.")
                for stage in stages:
                    _validate_snapshot_object(stage, SNAPSHOT_ENTRY_FIELDS[key], key)
                    _validate_snapshot_enums(key, stage)
            continue
        if key == "marksheet":
            if value is not None:
                _validate_snapshot_object(value, SNAPSHOT_ENTRY_FIELDS[key], key)
            continue
        if not isinstance(value, list):
            raise HTTPException(status_code=400, detail=f"{key} must be a list.")
        for entry in value:
            _validate_snapshot_object(entry, SNAPSHOT_ENTRY_FIELDS[key], key)
            _validate_snapshot_enums(key, entry)
            list_fields = {
                "jobs": {"allowedLevels", "requiredSkillTags"},
                "questionBank": {"options"},
                "examinerSlots": {"remedialTasks"},
                "evaluations": {"skillsets", "remedialTasks"},
                "oneOnOneSlots": {"remedialTasks"},
            }.get(key, set())
            for field in list_fields.intersection(entry):
                _validate_string_list(entry[field], f"{key}.{field}")
            if key == "questionBank":
                required_fields = {"id", "domain", "track", "prompt", "options", "correctIndex"}
                if required_fields - set(entry):
                    raise HTTPException(
                        status_code=400,
                        detail="questionBank entries require id, domain, track, prompt, options and correctIndex.",
                    )
                correct_index = entry["correctIndex"]
                if (
                    not 2 <= len(entry["options"]) <= 6
                    or not isinstance(correct_index, int)
                    or isinstance(correct_index, bool)
                    or not 0 <= correct_index < len(entry["options"])
                ):
                    raise HTTPException(
                        status_code=400,
                        detail="questionBank correctIndex must reference an available option.",
                    )
            if key == "registrations":
                for profile_key, fields in REGISTRATION_PROFILE_FIELDS.items():
                    if profile_key in entry and entry[profile_key] is not None:
                        _validate_snapshot_object(entry[profile_key], fields, profile_key)
            if key == "helpdeskTickets" and "comments" in entry:
                comments = entry["comments"]
                if not isinstance(comments, list):
                    raise HTTPException(status_code=400, detail="helpdesk ticket comments must be a list.")
                for comment in comments:
                    _validate_snapshot_object(
                        comment,
                        {
                            "author",
                            "role",
                            "text",
                            "createdAt",
                            "id",
                            "authorName",
                            "authorRole",
                            "body",
                        },
                        "helpdesk comment",
                    )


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


DEFAULT_ACTIVITIES = []


class TrainingStageDTO(BaseModel):
    model_config = ConfigDict(extra="forbid")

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
    model_config = ConfigDict(extra="forbid")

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
    activityTitleSnapshot: Optional[str] = None
    activityPointsSnapshot: Optional[int] = None
    activityDomainSnapshot: Optional[str] = None
    activityTypeSnapshot: Optional[str] = None
    catalogueVersionSnapshot: Optional[int] = None


class StudentProfileDTO(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Student identity
    studentRoll: str
    fullName: Optional[str] = None
    iitmEmail: Optional[str] = None

    # Academic and placement details
    program: Optional[ProgramType] = None
    programLevel: Optional[ProgramLevel] = None
    degreeType: Optional[DegreeType] = None
    cgpa: Optional[Decimal] = Field(default=None, ge=Decimal("0"), le=Decimal("10"))
    activeBacklogs: Optional[int] = Field(default=None, ge=0)
    applyingTrack: Optional[StudentApplyingTrack] = None
    targetDomain: Optional[StudentTargetDomain] = None

    # Personal details
    gender: Optional[str] = None
    category: Optional[str] = None
    personalEmail: Optional[str] = None
    mobileNumber: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None

    # Professional details
    isWorkingProfessional: Optional[bool] = None
    category: Optional[StudentCategory] = None
    yearsOfExperience: Optional[Decimal] = Field(default=None, ge=Decimal("0"), le=Decimal("50"))
    workDomain: Optional[WorkDomain] = None
    currentCtcLpa: Optional[Decimal] = Field(default=None, ge=Decimal("0"), le=Decimal("500"))

    presentCompany: Optional[str] = None
    workLocation: Optional[str] = None

    # Career profile
    headline: Optional[str] = None
    bio: Optional[str] = None
    githubUrl: Optional[str] = None
    linkedinUrl: Optional[str] = None
    kaggleUrl: Optional[str] = None
    portfolioUrl: Optional[str] = None
    preferredRoles: Optional[str] = None
    preferredLocations: Optional[str] = None
    isOpenToRelocate: Optional[bool] = None

    # Marksheet metadata
    marksheetFileName: Optional[str] = None
    marksheetSizeBytes: Optional[int] = None
    marksheetUploadedAt: Optional[str] = None

    # Child records
    skills: Optional[list[str]] = None
    projects: Optional[list[dict[str, Any]]] = None
    experiences: Optional[list[dict[str, Any]]] = None

    # Administrative fields
    isSuspended: Optional[bool] = None
    noShowCount: Optional[int] = Field(default=None, ge=0)

    @model_validator(mode="after")
    def validate_nested_records(self) -> "StudentProfileDTO":
        for project in self.projects or []:
            _validate_snapshot_object(
                project,
                {"id", "title", "description", "techStack", "repoUrl", "liveUrl"},
                "student project",
            )

        for experience in self.experiences or []:
            _validate_snapshot_object(
                experience,
                {
                    "id",
                    "organization",
                    "roleTitle",
                    "experienceType",
                    "description",
                    "isCurrent",
                    "startDate",
                    "endDate",
                },
                "student experience",
            )

        return self


class HelpdeskTicketDTO(BaseModel):
    model_config = ConfigDict(extra="forbid")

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

    @model_validator(mode="after")
    def validate_comments(self) -> "HelpdeskTicketDTO":
        for comment in self.comments:
            _validate_snapshot_object(
                comment,
                {
                    "author",
                    "role",
                    "text",
                    "createdAt",
                    "id",
                    "authorName",
                    "authorRole",
                    "body",
                },
                "helpdesk comment",
            )
        return self


class PortalSyncPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    studentRoll: str = Field(default="")
    trainingStages: list[TrainingStageDTO] = Field(default_factory=list)
    activitySubmissions: list[ActivitySubmissionDTO] = Field(default_factory=list)
    studentProfile: Optional[StudentProfileDTO] = None
    helpdeskTickets: list[HelpdeskTicketDTO] = Field(default_factory=list)
    snapshot: dict[str, Any] = Field(default_factory=dict)
    # Outside the snapshot, because clients send the snapshot back when they save.
    studentBadges: list[dict[str, Any]] = Field(default_factory=list)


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


class ExaminerAvailabilityDTO(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        populate_by_name=True,
    )

    id: str = Field(..., min_length=1, max_length=48)
    instructor_email: str = Field(
        ...,
        alias="instructorEmail",
        min_length=3,
        max_length=255,
    )
    date: str = Field(..., min_length=10, max_length=32)
    slot_time: str = Field(
        ...,
        alias="slotTime",
        min_length=1,
        max_length=48,
    )


class BulkExaminerAvailabilityRequest(BaseModel):
    slots: list[ExaminerAvailabilityDTO] = Field(
        ...,
        min_length=1,
        max_length=200,
    )


async def _ensure_roll_stages(db: AsyncSession, roll: str) -> list[StudentTrainingStageRecord]:
    normalized_roll = roll.strip().upper()

    if not normalized_roll:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid student roll number is required to initialize training stages.",
        )

    rows = (
        (
            await db.execute(
                select(StudentTrainingStageRecord)
                .where(StudentTrainingStageRecord.student_roll == normalized_roll)
                .order_by(
                    StudentTrainingStageRecord.level,
                    StudentTrainingStageRecord.stage_num,
                )
            )
        )
        .scalars()
        .all()
    )

    if not rows:
        rows_to_insert = [{"student_roll": normalized_roll, **dict(item)} for item in DEFAULT_STAGE_ROWS]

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
                    .order_by(
                        StudentTrainingStageRecord.level,
                        StudentTrainingStageRecord.stage_num,
                    )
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
        escaped_roll = roll.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        prefix = f"{escaped_roll}@"
        stmt = stmt.where(ActivityPointSubmissionRecord.student_email.ilike(f"{prefix}%", escape="\\"))

    rows = (await db.execute(stmt)).scalars().all()
    return list(rows)


async def _get_student_record(db: AsyncSession, roll: str) -> Optional[Student]:
    normalized_roll = roll.strip().upper()

    if not normalized_roll:
        return None

    result = await db.execute(
        select(Student)
        .options(
            selectinload(Student.profile),
            selectinload(Student.skills),
            selectinload(Student.projects),
            selectinload(Student.experiences),
        )
        .where(func.upper(Student.roll_number) == normalized_roll)
    )
    return result.scalar_one_or_none()


@router.get("/sync", response_model=PortalSyncPayload)
async def get_portal_sync_alias(
    student_roll: str = "",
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
    student_roll: str = "",
    scope_student_only: bool = False,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> PortalSyncPayload:
    """Hydrates roll-isolated stages, activities, profile, resumes, slots, evaluations, applications, offers, and helpdesk tickets from normalized PostgreSQL tables."""
    normalized_roll = student_roll.strip().upper()
    role = principal.active_role
    staff_roles = {
        RoleName.PLACEMENT_COORDINATOR,
        RoleName.ADMIN,
    }
    is_staff = role in staff_roles
    is_student = role == RoleName.STUDENT
    is_recruiter = role == RoleName.RECRUITER
    is_examiner = role == RoleName.EXAMINER
    user_email = principal.user.email.strip().lower()

    if is_student:
        student = (
            await db.execute(select(Student).where(Student.user_id == principal.user.id))
        ).scalar_one_or_none()
        if student is None or not student.roll_number.strip():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile has not been submitted.",
            )
        normalized_roll = student.roll_number.strip().upper()
        scope_student_only = True

    owned_job_codes = select(JobPosting.job_code).where(JobPosting.created_by == principal.user.id)
    recruiter_rolls: set[str] = set()
    if is_recruiter:
        recruiter_rolls = {
            roll.strip().upper()
            for roll in (
                await db.execute(
                    select(PortalJobApplicationRecord.student_roll)
                    .where(PortalJobApplicationRecord.job_code.in_(owned_job_codes))
                    .distinct()
                )
            ).scalars()
        }

    examiner_rolls: set[str] = set()
    if is_examiner:
        assigned_emails = {
            email.strip().lower()
            for email in (
                await db.execute(
                    select(OneOnOneSlotRecordModel.student_email).where(
                        OneOnOneSlotRecordModel.instructor_email == principal.user.email.strip().lower()
                    )
                )
            ).scalars()
            if email and "@" in email
        }
        examiner_rolls = {
            roll.strip().upper()
            for roll in (
                await db.execute(
                    select(Student.roll_number)
                    .join(User, User.id == Student.user_id)
                    .where(func.lower(User.email).in_(assigned_emails))
                )
            ).scalars()
        }

        examiner_rolls.update(
            roll.strip().upper()
            for roll in (
                await db.execute(
                    select(PortalExaminerEvaluationRecord.student_roll).where(
                        PortalExaminerEvaluationRecord.examiner_email == principal.user.email.strip().lower()
                    )
                )
            ).scalars()
        )

    recruiter_has_roll_access = is_recruiter and normalized_roll in recruiter_rolls
    examiner_has_roll_access = is_examiner and normalized_roll in examiner_rolls
    can_view_student_profile = is_staff or is_student or recruiter_has_roll_access or examiner_has_roll_access
    can_view_training_data = is_staff or is_student or examiner_has_roll_access
    can_view_resume_data = is_staff or is_student or recruiter_has_roll_access
    can_view_marksheet = is_staff or is_student
    student_activity_roll = None
    if (
        is_student
        or recruiter_has_roll_access
        or examiner_has_roll_access
        or (is_staff and scope_student_only)
    ):
        student_activity_roll = normalized_roll

    stage_rows = (
        (
            await db.execute(
                select(StudentTrainingStageRecord)
                .where(StudentTrainingStageRecord.student_roll == normalized_roll)
                .order_by(
                    StudentTrainingStageRecord.level,
                    StudentTrainingStageRecord.stage_num,
                )
            )
        )
        .scalars()
        .all()
        if can_view_training_data and normalized_roll
        else []
    )

    act_rows = (
        await _ensure_activities(db, roll=student_activity_roll)
        if is_staff or is_student or examiner_has_roll_access
        else []
    )
    student_row = (
        await _get_student_record(db, normalized_roll)
        if can_view_student_profile and normalized_roll
        else None
    )

    student_user = await db.get(User, student_row.user_id) if student_row is not None else None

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
        if can_view_resume_data
        else []
    )

    slot_stmt = select(OneOnOneSlotRecordModel).order_by(OneOnOneSlotRecordModel.date.asc())

    if is_student:
        slot_stmt = slot_stmt.where(func.lower(OneOnOneSlotRecordModel.student_email) == user_email)
    elif is_examiner:
        examiner_email = principal.user.email.strip().lower()
        slot_stmt = slot_stmt.where(OneOnOneSlotRecordModel.instructor_email == examiner_email)
    elif not is_staff:
        slot_stmt = slot_stmt.where(false())

    slot_rows = (await db.execute(slot_stmt)).scalars().all()

    # Normalized examiner evaluations
    eval_stmt = select(PortalExaminerEvaluationRecord).order_by(
        PortalExaminerEvaluationRecord.created_at.desc()
    )

    if is_student:
        eval_stmt = eval_stmt.where(PortalExaminerEvaluationRecord.student_roll == normalized_roll)
    elif is_examiner:
        examiner_email = principal.user.email.strip().lower()
        eval_stmt = eval_stmt.where(PortalExaminerEvaluationRecord.examiner_email == examiner_email)
    elif not is_staff:
        eval_stmt = eval_stmt.where(false())

    eval_rows = (await db.execute(eval_stmt)).scalars().all()

    # Normalized ATS applications
    app_stmt = select(PortalJobApplicationRecord).order_by(PortalJobApplicationRecord.created_at.desc())
    if is_student:
        app_stmt = app_stmt.where(PortalJobApplicationRecord.student_roll == normalized_roll)
    elif is_recruiter:
        app_stmt = app_stmt.where(PortalJobApplicationRecord.job_code.in_(owned_job_codes))
    elif not is_staff:
        app_stmt = app_stmt.where(false())
    app_rows = (await db.execute(app_stmt)).scalars().all()
    visible_application_ids = [application.id for application in app_rows]

    # Normalized interviews & offers
    int_stmt = select(PortalInterviewRecord).order_by(PortalInterviewRecord.created_at.desc())
    offer_stmt = select(PortalOfferLetterRecord).order_by(PortalOfferLetterRecord.created_at.desc())
    if is_student:
        int_stmt = int_stmt.where(PortalInterviewRecord.student_roll == normalized_roll)
        offer_stmt = offer_stmt.where(PortalOfferLetterRecord.student_roll == normalized_roll)
    elif is_recruiter:
        int_stmt = int_stmt.where(PortalInterviewRecord.application_id.in_(visible_application_ids))
        offer_stmt = offer_stmt.where(PortalOfferLetterRecord.application_id.in_(visible_application_ids))
    elif not is_staff:
        int_stmt = int_stmt.where(false())
        offer_stmt = offer_stmt.where(false())
    interview_rows = (await db.execute(int_stmt)).scalars().all()
    offer_rows = (await db.execute(offer_stmt)).scalars().all()

    # Normalized helpdesk tickets
    ticket_stmt = select(HelpdeskTicketRecord).order_by(HelpdeskTicketRecord.created_at.desc())
    if is_student:
        ticket_stmt = ticket_stmt.where(func.lower(HelpdeskTicketRecord.raised_by_email) == user_email)
    elif not is_staff:
        ticket_stmt = ticket_stmt.where(false())
    ticket_rows = (await db.execute(ticket_stmt)).scalars().all()

    # Supplementary snapshot fallback for legacy keys / marksheet
    global_snap_row = (
        await db.execute(
            select(PortalStateSnapshot).where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
        )
    ).scalar_one_or_none()
    global_payload = dict(global_snap_row.payload) if global_snap_row else {}
    global_payload = {key: value for key, value in global_payload.items() if key in GLOBAL_SNAPSHOT_KEYS}
    global_payload.pop("resumes", None)
    global_payload.pop("marksheet", None)

    # Never trust denormalized snapshot collections for role-scoped records.
    for key in (
        "oneOnOneSlots",
        "evaluations",
        "applications",
        "interviews",
        "offers",
        "helpdeskTickets",
    ):
        global_payload.pop(key, None)

    administrative_roles = {RoleName.ADMIN}
    if is_student or is_recruiter or is_examiner:
        registrations = global_payload.get("registrations")
        if isinstance(registrations, list):
            scoped_rolls = recruiter_rolls if is_recruiter else examiner_rolls if is_examiner else set()
            scoped_student_emails = {
                email.strip().lower()
                for email in (
                    await db.execute(
                        select(User.email)
                        .join(Student, Student.user_id == User.id)
                        .where(func.upper(Student.roll_number).in_(scoped_rolls))
                    )
                ).scalars()
            }

            global_payload["registrations"] = [
                registration
                for registration in registrations
                if isinstance(registration, dict)
                and (
                    str(registration.get("email", "")).strip().lower() == user_email
                    or (
                        not is_student
                        and registration.get("role") == RoleName.STUDENT.value
                        and str(registration.get("email", "")).strip().lower() in scoped_student_emails
                    )
                )
            ]
        else:
            global_payload.pop("registrations", None)

    if role not in {RoleName.ADMIN, RoleName.PLACEMENT_COORDINATOR}:
        global_payload.pop("questionBank", None)
    if role not in administrative_roles:
        global_payload.pop("auditLogs", None)

    if not can_view_training_data:
        global_payload.pop("trainingStagesByRoll", None)
    else:
        # The stored rows win over the snapshot, which only holds what one page last saw.
        saved = global_payload.get("trainingStagesByRoll")
        saved = saved if isinstance(saved, dict) else {}
        if not is_staff:
            saved = {normalized_roll: saved[normalized_roll]} if normalized_roll in saved else {}
        global_payload["trainingStagesByRoll"] = {
            **saved,
            **await stages_by_roll(db, None if is_staff else normalized_roll),
        }

    if is_student:
        examiner_slots = global_payload.get("examinerSlots", [])

        if isinstance(examiner_slots, list):
            examiner_users = (
                (
                    await db.execute(
                        select(User)
                        .join(UserRole, UserRole.user_id == User.id)
                        .join(Role, Role.id == UserRole.role_id)
                        .where(Role.name == RoleName.EXAMINER)
                    )
                )
                .scalars()
                .all()
            )

            approved_examiner_emails = {
                str(examiner.email).strip().lower()
                for examiner in examiner_users
                if examiner.is_active and str(examiner.approval_status).upper() == "APPROVED"
            }

            global_payload["examinerSlots"] = [
                {
                    key: value
                    for key, value in slot.items()
                    if key not in {"requestedByEmail", "requestedByName"}
                }
                for slot in examiner_slots
                if isinstance(slot, dict)
                and str(slot.get("instructorEmail", slot.get("instructor_email", "")) or "").strip().lower()
                in approved_examiner_emails
            ]
        else:
            global_payload.pop("examinerSlots", None)

    elif is_examiner:
        examiner_email = principal.user.email.strip().lower()
        examiner_slots = global_payload.get("examinerSlots", [])
        if isinstance(examiner_slots, list):
            global_payload["examinerSlots"] = [
                slot
                for slot in examiner_slots
                if isinstance(slot, dict)
                and str(slot.get("instructorEmail", slot.get("instructor_email", ""))).strip().lower()
                == examiner_email
            ]
        else:
            global_payload.pop("examinerSlots", None)
    elif not is_staff:
        global_payload.pop("examinerSlots", None)

    roll_docs_key = f"STUDENT_DOCS::{normalized_roll}" if normalized_roll else None
    roll_docs_row = (
        (
            await db.execute(
                select(PortalStateSnapshot).where(PortalStateSnapshot.scope_key == roll_docs_key)
            )
        ).scalar_one_or_none()
        if can_view_resume_data or can_view_marksheet
        else None
    )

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
        if can_view_marksheet and roll_docs_row and isinstance(roll_docs_row.payload, dict)
        else None
    )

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

    global_payload["evaluations"] = [
        {
            "id": e.id,
            "slotId": e.slot_id,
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

    student_badges: list[dict[str, Any]] = []
    if is_staff:
        badge_rows = await db.execute(
            select(SkillBadge, Course.code, Student.roll_number)
            .join(Course, SkillBadge.course_id == Course.id)
            .join(Student, SkillBadge.student_id == Student.id)
            .order_by(SkillBadge.issued_at)
        )
        student_badges = [
            {
                "code": badge.verification_code,
                "courseCode": course_code,
                "skillName": badge.skill_name,
                "scorePct": badge.score_pct,
                "issuedAt": badge.issued_at.isoformat(),
                "studentRoll": roll_number,
            }
            for badge, course_code, roll_number in badge_rows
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
                activityTitleSnapshot=a.activity_title_snapshot,
                activityPointsSnapshot=a.activity_points_snapshot,
                activityDomainSnapshot=a.activity_domain_snapshot,
                activityTypeSnapshot=a.activity_type_snapshot,
                catalogueVersionSnapshot=a.catalogue_version_snapshot,
            )
            for a in act_rows
        ],
        studentProfile=(
            StudentProfileDTO(
                studentRoll=student_row.roll_number,
                fullName=student_user.full_name,
                iitmEmail=student_user.email,
                personalEmail=student_row.profile.personal_email or "",
                mobileNumber=student_row.profile.phone or "",
                gender=student_row.profile.gender,
                category=student_row.profile.category,
                state=student_row.profile.state,
                cgpa=str(student_row.cgpa),
                activeBacklogs=student_row.active_backlogs,
                program=student_row.program,
                programLevel=student_row.current_level.value,
                degreeType=student_row.degree_type.value,
                applyingTrack=student_row.applying_track,
                targetDomain=student_row.target_domain,
                headline=student_row.profile.headline or "",
                githubUrl=student_row.profile.github_url or "",
                linkedinUrl=student_row.profile.linkedin_url or "",
                kaggleUrl=student_row.profile.kaggle_url or "",
                portfolioUrl=student_row.profile.portfolio_url or "",
                skills=[skill.skill_name for skill in student_row.skills],
                projects=[
                    {
                        "id": str(project.id),
                        "title": project.title,
                        "description": project.description,
                        "techStack": project.tech_stack,
                        "repoUrl": project.repo_url,
                        "liveUrl": project.live_url,
                    }
                    for project in student_row.projects
                ],
                experiences=[
                    {
                        "id": str(experience.id),
                        "organization": experience.organization,
                        "roleTitle": experience.role_title,
                        "experienceType": experience.experience_type,
                        "description": experience.description,
                        "isCurrent": experience.is_current,
                        "startDate": (experience.start_date.isoformat() if experience.start_date else None),
                        "endDate": (experience.end_date.isoformat() if experience.end_date else None),
                    }
                    for experience in student_row.experiences
                ],
                isSuspended=student_row.is_suspended,
                noShowCount=student_row.no_show_count,
            )
            if (student_row is not None and student_row.profile is not None and student_user is not None)
            else None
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
        studentBadges=student_badges,
    )


@router.put("/sync", response_model=dict[str, str])
async def sync_portal_state(
    payload: PortalSyncPayload,
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    """Atomically persists stages, activities, profile, resumes, slots, evaluations, applications, interviews, offers, and helpdesk tickets into normalized PostgreSQL tables."""
    unknown_snapshot_keys = set(payload.snapshot) - GLOBAL_SNAPSHOT_KEYS - SYNC_COMPATIBILITY_KEYS
    if unknown_snapshot_keys:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported snapshot field(s): {', '.join(sorted(unknown_snapshot_keys))}.",
        )
    _validate_snapshot_entries(payload.snapshot)

    authenticated_student = None
    if principal.active_role == RoleName.STUDENT:
        authenticated_student = (
            await db.execute(select(Student).where(Student.user_id == principal.user.id))
        ).scalar_one_or_none()
        if authenticated_student is None or not authenticated_student.roll_number.strip():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Student profile has not been submitted.",
            )
        normalized_roll = authenticated_student.roll_number.strip().upper()
    else:
        normalized_roll = (
            "" if principal.active_role == RoleName.RECRUITER else payload.studentRoll.strip().upper()
        )

    # 1. Training stages (BRULE-09: max 2 attempts)
    if payload.trainingStages and principal.active_role in {
        RoleName.PLACEMENT_COORDINATOR,
        RoleName.ADMIN,
    }:
        if not normalized_roll:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Select a student before saving training stages.",
            )

        existing_stages = await _ensure_roll_stages(db, normalized_roll)
        stage_map = {s.stage_id: s for s in existing_stages}
        changed = []
        for st in payload.trainingStages:
            if st.attemptsUsed > 2:
                raise HTTPException(
                    status_code=409,
                    detail=f"Stage {st.id} exceeds maximum 2 attempts limit (BRULE-09).",
                )
            rec = stage_map.get(st.id)
            if rec is None or st.attemptsUsed < 1 or rec.evaluation_type == "ONE_ON_ONE":
                continue
            is_marks = rec.evaluation_type == "MARKS"
            if not is_marks and st.statusText not in {"Hire", "No-Hire"}:
                continue
            changed.append(
                StageResultIn(
                    stageId=st.id,
                    attempt=st.attemptsUsed,
                    marks=st.obtainedMarks if is_marks else None,
                    outcome=None if is_marks else st.statusText,
                )
            )
        await apply_stage_results(db, principal, normalized_roll, existing_stages, changed, None)

    # 2. Activity ledger submissions
    if payload.activitySubmissions:
        if principal.active_role == RoleName.STUDENT:
            for sub in payload.activitySubmissions:
                existing = await db.get(ActivityPointSubmissionRecord, sub.id)

                # Students cannot overwrite existing submissions or reviews.
                if existing:
                    if existing.student_email.strip().lower() != principal.user.email.strip().lower():
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail="This proof was not saved. Submit it again.",
                        )
                    continue
                await check_new_proof(
                    db,
                    email=principal.user.email,
                    activity_id=sub.activityId,
                    proof_url=sub.proofUrl,
                    completed=sub.completedDate,
                )

                # Resolve the activity from the currently published catalogue.
                catalogue_result = await db.execute(
                    select(ActivityCatalogueItem, ActivityCatalogueVersion)
                    .join(
                        ActivityCatalogueVersion,
                        ActivityCatalogueVersion.id == ActivityCatalogueItem.catalogue_version_id,
                    )
                    .where(
                        ActivityCatalogueItem.activity_id == sub.activityId,
                        ActivityCatalogueItem.is_active.is_(True),
                        ActivityCatalogueVersion.status == "PUBLISHED",
                    )
                    .order_by(ActivityCatalogueVersion.version_number.desc())
                    .limit(1)
                )
                catalogue_entry = catalogue_result.one_or_none()

                if catalogue_entry is None:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Activity {sub.activityId} is not available "
                            "in the currently published catalogue."
                        ),
                    )

                activity, version = catalogue_entry

                # Save immutable catalogue snapshots from PostgreSQL.
                db.add(
                    ActivityPointSubmissionRecord(
                        id=sub.id,
                        student_name=principal.user.full_name,
                        student_email=principal.user.email,
                        activity_id=activity.activity_id,
                        evidence_file_name=sub.evidenceFileName,
                        evidence_file_type=sub.evidenceFileType,
                        evidence_file_size=sub.evidenceFileSize,
                        proof_url=sub.proofUrl,
                        completed_date=sub.completedDate,
                        review_status="PENDING_COORDINATOR",
                        reviewer_note=None,
                        activity_title_snapshot=activity.title,
                        activity_points_snapshot=activity.points,
                        activity_domain_snapshot=activity.domain,
                        activity_type_snapshot=activity.activity_type,
                        catalogue_version_snapshot=version.version_number,
                    )
                )

        elif principal.active_role in {
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        }:
            for sub in payload.activitySubmissions:
                existing = await db.get(ActivityPointSubmissionRecord, sub.id)

                # Review actions must never overwrite submission snapshots.
                if existing is None:
                    continue

                existing.review_status = sub.reviewStatus
                existing.reviewer_note = sub.reviewerNote

        # 3. Student Career & Academic Profile
    if payload.studentProfile:
        if not normalized_roll:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Select a student before saving student profile information.",
            )

        p = payload.studentProfile

        if principal.active_role in {
            RoleName.STUDENT,
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        }:
            # Only update an existing canonical Student.
            # Never fabricate a Student from portal sync.
            result = await db.execute(
                select(Student)
                .options(selectinload(Student.profile))
                .where(func.upper(Student.roll_number) == normalized_roll)
            )
            student = result.scalar_one_or_none()

            if student is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Canonical student record was not found.",
                )

            supplied = p.model_fields_set

            # Academic and placement fields.
            if "program" in supplied and p.program is not None:
                student.program = p.program

            if "programLevel" in supplied and p.programLevel is not None:
                student.current_level = p.programLevel

            if "degreeType" in supplied and p.degreeType is not None:
                student.degree_type = p.degreeType

            if "cgpa" in supplied and p.cgpa is not None:
                student.cgpa = p.cgpa

            if "activeBacklogs" in supplied and p.activeBacklogs is not None:
                student.active_backlogs = p.activeBacklogs

            if "applyingTrack" in supplied:
                student.applying_track = p.applyingTrack

            if "targetDomain" in supplied:
                student.target_domain = p.targetDomain

            # Administrative fields cannot be changed by a Student.
            if principal.active_role in {
                RoleName.PLACEMENT_COORDINATOR,
                RoleName.ADMIN,
            }:
                if "isSuspended" in supplied and p.isSuspended is not None:
                    student.is_suspended = p.isSuspended

                if "noShowCount" in supplied and p.noShowCount is not None:
                    student.no_show_count = p.noShowCount

            # Ensure the one-to-one canonical profile exists.
            profile = student.profile

            if profile is None:
                profile = StudentProfile(student_id=student.id)
                db.add(profile)
                await db.flush()

            # Personal information.
            if "gender" in supplied:
                profile.gender = p.gender

            if "category" in supplied and p.category is not None:
                profile.category = p.category

            if "personalEmail" in supplied:
                profile.personal_email = p.personalEmail.strip().lower() if p.personalEmail else None

            if "mobileNumber" in supplied:
                profile.phone = p.mobileNumber

            if "city" in supplied:
                profile.city = p.city

            if "state" in supplied:
                profile.state = p.state

            # Professional information.
            if "isWorkingProfessional" in supplied and p.isWorkingProfessional is not None:
                profile.is_working_professional = p.isWorkingProfessional

            if "yearsOfExperience" in supplied:
                profile.years_of_experience = p.yearsOfExperience

            if "workDomain" in supplied:
                profile.work_domain = p.workDomain

            if "presentCompany" in supplied:
                profile.present_company = p.presentCompany

            if "workLocation" in supplied:
                profile.work_location = p.workLocation

            if "currentCtcLpa" in supplied:
                profile.current_ctc_lpa = p.currentCtcLpa

            # Career profile.
            if "headline" in supplied:
                profile.headline = p.headline

            if "bio" in supplied:
                profile.bio = p.bio

            if "githubUrl" in supplied:
                profile.github_url = p.githubUrl

            if "linkedinUrl" in supplied:
                profile.linkedin_url = p.linkedinUrl

            if "kaggleUrl" in supplied:
                profile.kaggle_url = p.kaggleUrl

            if "portfolioUrl" in supplied:
                profile.portfolio_url = p.portfolioUrl

            if "preferredRoles" in supplied:
                profile.preferred_roles = p.preferredRoles

            if "preferredLocations" in supplied:
                profile.preferred_locations = p.preferredLocations

            if "isOpenToRelocate" in supplied and p.isOpenToRelocate is not None:
                profile.is_open_to_relocate = p.isOpenToRelocate

            # Skills are additive here. Empty arrays must never delete
            # skills already stored in the canonical child table.
            if p.skills:
                existing_result = await db.execute(
                    select(StudentSkill.skill_name).where(StudentSkill.student_id == student.id)
                )
                existing_skills = {name.strip().casefold() for name in existing_result.scalars().all()}

                for skill_name in p.skills:
                    clean_skill = skill_name.strip()

                    if clean_skill and clean_skill.casefold() not in existing_skills:
                        db.add(
                            StudentSkill(
                                student_id=student.id,
                                skill_name=clean_skill,
                            )
                        )
                        existing_skills.add(clean_skill.casefold())

            # fullName and iitmEmail are identity fields owned by User.
            # Marksheet metadata is owned by the marksheet upload endpoint.
            # Project and experience writes will be handled separately
            # through canonical child-record persistence.

    # 4. Helpdesk Tickets
    if payload.helpdeskTickets:
        staff_roles = {
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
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
        role = principal.active_role
        snapshot_write_roles = {
            "registrations": {RoleName.ADMIN},
            "jobs": {RoleName.RECRUITER, RoleName.ADMIN},
            "questionBank": {RoleName.ADMIN, RoleName.PLACEMENT_COORDINATOR},
            "trainingStagesByRoll": {
                RoleName.PLACEMENT_COORDINATOR,
                RoleName.ADMIN,
            },
            "examinerSlots": {
                RoleName.PLACEMENT_COORDINATOR,
                RoleName.ADMIN,
            },
            "auditLogs": {RoleName.ADMIN},
        }
        for key, allowed_roles in snapshot_write_roles.items():
            if key in payload.snapshot and role not in allowed_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"You are not authorised to synchronize {key}.",
                )

        document_keys = {"resumes", "marksheet"}
        if document_keys.intersection(payload.snapshot) and role not in {
            RoleName.STUDENT,
            RoleName.ADMIN,
        }:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorised to synchronize student documents.",
            )

        for key in ("applications", "interviews", "offers"):
            if key in payload.snapshot and not isinstance(payload.snapshot[key], list):
                raise HTTPException(status_code=400, detail=f"{key} must be a list.")

        snap_copy = dict(payload.snapshot)
        roll_resumes = snap_copy.pop("resumes", None)
        roll_marksheet = snap_copy.pop("marksheet", None)
        snap_copy.pop("oneOnOneSlots", None)
        snap_copy.pop("evaluations", None)
        apps_list = snap_copy.pop("applications", None)

        interviews_list = snap_copy.pop("interviews", None)
        offers_list = snap_copy.pop("offers", None)
        snap_copy.pop("helpdeskTickets", None)
        pending_student_acceptances: list[tuple[PortalJobApplicationRecord, str]] = []

        # 5. Normalized Resumes per roll (BRULE-55: max 3 active resume versions)
        if isinstance(roll_resumes, list):
            if len(roll_resumes) > 3:
                raise HTTPException(
                    status_code=409,
                    detail="Students may maintain up to three active resume versions (BRULE-55).",
                )
            if any(not isinstance(resume, dict) for resume in roll_resumes):
                raise HTTPException(status_code=400, detail="Invalid resume record.")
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
        elif "resumes" in payload.snapshot and roll_resumes is not None:
            raise HTTPException(status_code=400, detail="resumes must be a list.")
        if roll_marksheet is not None and not isinstance(roll_marksheet, dict):
            raise HTTPException(status_code=400, detail="marksheet must be an object.")

        # 6. Normalized 1-on-1 Evaluation Slots
        # These records are managed only by the dedicated booking,
        # approval and examiner-evaluation endpoints.
        # Ignore client-supplied oneOnOneSlots during generic state sync.

        # 7. Normalized Examiner Evaluations
        # Evaluation records are managed only by the dedicated
        # /training/examiner/evaluations endpoint.
        # Ignore client-supplied evaluations during generic state sync.

        # 8. Normalized ATS applications. The job and student identities are
        # loaded from PostgreSQL; snapshot identity fields are never authoritative.
        if isinstance(apps_list, list):
            ats_roles = {
                RoleName.STUDENT,
                RoleName.RECRUITER,
                RoleName.ADMIN,
            }
            if principal.active_role not in ats_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorised to synchronize application records.",
                )

            own_roll = authenticated_student.roll_number.strip().upper() if authenticated_student else ""
            applications_entering_offered: set[str] = set()
            for record in apps_list:
                if not isinstance(record, dict):
                    raise HTTPException(status_code=400, detail="Invalid application record.")

                application_id = str(record.get("id", "")).strip()
                if not application_id or len(application_id) > 48:
                    raise HTTPException(status_code=400, detail="Invalid application identifier.")

                existing_app = await db.get(PortalJobApplicationRecord, application_id)

                requested_status = str(record.get("status", "APPLIED")).strip().upper()
                if requested_status not in {item.value for item in ApplicationStatus}:
                    raise HTTPException(status_code=400, detail="Invalid application status.")

                if existing_app is None:
                    if principal.active_role == RoleName.RECRUITER:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="Recruiters cannot create student applications.",
                        )
                    if requested_status != ApplicationStatus.APPLIED.value:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="New applications must start in APPLIED status.",
                        )
                    if principal.active_role == RoleName.STUDENT:
                        student_roll = own_roll
                        if requested_status != ApplicationStatus.APPLIED.value:
                            raise HTTPException(
                                status_code=status.HTTP_403_FORBIDDEN,
                                detail="Students may only submit new applications.",
                            )
                    else:
                        student_roll = str(record.get("studentRoll", "")).strip().upper()

                    if not student_roll:
                        raise HTTPException(status_code=400, detail="Student identity is required.")
                    student = (
                        authenticated_student
                        if principal.active_role == RoleName.STUDENT
                        else (
                            await db.execute(select(Student).where(Student.roll_number == student_roll))
                        ).scalar_one_or_none()
                    )
                    if student is None:
                        raise HTTPException(status_code=404, detail="Student profile not found.")

                    try:
                        job_uuid = uuid.UUID(str(record.get("jobId", "")).strip())
                    except (TypeError, ValueError):
                        raise HTTPException(status_code=404, detail="Job posting not found.")
                    job = await db.get(JobPosting, job_uuid)
                    if job is None:
                        raise HTTPException(status_code=404, detail="Job posting not found.")
                    if job.status != JobStatus.OPEN:
                        raise HTTPException(status_code=409, detail="Drive is closed for applications.")

                    student = await lock_student_for_placement_policy(db, student.id)
                    if await student_has_placement_lock(db, student):
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail=BRULE49_CONFLICT_DETAIL,
                        )

                    existing_pair = (
                        await db.execute(
                            select(PortalJobApplicationRecord).where(
                                PortalJobApplicationRecord.job_id == str(job.id),
                                PortalJobApplicationRecord.student_roll == student_roll,
                            )
                        )
                    ).scalar_one_or_none()
                    if existing_pair is not None:
                        raise HTTPException(
                            status_code=409,
                            detail="Duplicate application: You have already applied to this drive.",
                        )

                    existing_domain_application = (
                        await db.execute(
                            select(JobApplication).where(
                                JobApplication.job_id == job.id,
                                JobApplication.student_id == student.id,
                            )
                        )
                    ).scalar_one_or_none()
                    if existing_domain_application is not None:
                        raise HTTPException(
                            status_code=409,
                            detail="Duplicate application: You have already applied to this drive.",
                        )

                    if principal.active_role == RoleName.STUDENT or principal.active_role in {
                        RoleName.ADMIN,
                    }:
                        is_ready, verified_badges = await _get_student_readiness_context(db, student.id)
                        eligibility = evaluate_student_eligibility(
                            student,
                            job,
                            is_examiner_ready=is_ready,
                            verified_badges=verified_badges,
                        )
                        if not eligibility.eligible:
                            raise HTTPException(
                                status_code=status.HTTP_403_FORBIDDEN,
                                detail={
                                    "message": "Student does not satisfy job eligibility rules.",
                                    "reasons": eligibility.reasons,
                                },
                            )

                    student_user = await db.get(User, student.user_id)
                    if student_user is None:
                        raise HTTPException(status_code=404, detail="Student profile not found.")

                    if existing_domain_application is None:
                        db.add(
                            JobApplication(
                                job_id=job.id,
                                student_id=student.id,
                                status=ApplicationStatus.APPLIED,
                            )
                        )
                    portal_app = PortalJobApplicationRecord(
                        id=application_id,
                        job_id=str(job.id),
                        job_code=job.job_code,
                        company_name=job.company_name,
                        job_title=job.title,
                        role_type=job.role_type.value,
                        student_roll=student.roll_number,
                        student_name=student_user.full_name,
                        student_cgpa=str(student.cgpa),
                        resume_title=str(record.get("resumeTitle", ""))[:160],
                        status=ApplicationStatus.APPLIED.value,
                        applied_at=datetime.now(timezone.utc).isoformat(),
                    )
                    db.add(portal_app)
                    continue

                if principal.active_role == RoleName.STUDENT:
                    if existing_app.student_roll.strip().upper() != own_roll:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="Students may only synchronize their own applications.",
                        )
                    if requested_status == ApplicationStatus.OFFER_ACCEPTED.value:
                        pending_student_acceptances.append((existing_app, requested_status))

                    elif requested_status != existing_app.status:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="Students cannot change application status.",
                        )
                elif principal.active_role in {RoleName.RECRUITER, RoleName.ADMIN}:
                    try:
                        job_uuid = uuid.UUID(existing_app.job_id)
                    except ValueError:
                        raise HTTPException(status_code=404, detail="Job posting not found.")
                    job = await db.get(JobPosting, job_uuid)
                    if job is None:
                        raise HTTPException(status_code=404, detail="Job posting not found.")
                    if principal.active_role == RoleName.RECRUITER and job.created_by != principal.user.id:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="You are not authorised to modify this application.",
                        )
                    if requested_status != existing_app.status:
                        if requested_status == ApplicationStatus.OFFERED.value:
                            applications_entering_offered.add(existing_app.id)
                        if requested_status == ApplicationStatus.OFFER_ACCEPTED.value:
                            raise HTTPException(
                                status_code=status.HTTP_403_FORBIDDEN,
                                detail="Only the student may accept an offer.",
                            )
                        if not is_application_transition_allowed(
                            ApplicationStatus(existing_app.status),
                            ApplicationStatus(requested_status),
                        ):
                            raise HTTPException(
                                status_code=status.HTTP_409_CONFLICT,
                                detail="Invalid application status transition.",
                            )
                        existing_app.status = requested_status

                    student = (
                        await db.execute(
                            select(Student).where(
                                Student.roll_number == existing_app.student_roll.strip().upper()
                            )
                        )
                    ).scalar_one_or_none()
                    if student is None:
                        raise HTTPException(status_code=404, detail="Student profile not found.")
                    student_user = await db.get(User, student.user_id)
                    if student_user is None:
                        raise HTTPException(status_code=404, detail="Student profile not found.")

                    domain_application = (
                        await db.execute(
                            select(JobApplication).where(
                                JobApplication.job_id == job.id,
                                JobApplication.student_id == student.id,
                            )
                        )
                    ).scalar_one_or_none()
                    if principal.active_role == RoleName.RECRUITER and domain_application is None:
                        raise HTTPException(
                            status_code=409,
                            detail="Application is not verified.",
                        )
                    if domain_application is not None:
                        domain_application.status = ApplicationStatus(existing_app.status)

                    existing_app.job_code = job.job_code
                    existing_app.company_name = job.company_name
                    existing_app.job_title = job.title
                    existing_app.role_type = job.role_type.value
                    existing_app.student_roll = student.roll_number
                    existing_app.student_name = student_user.full_name
                    existing_app.student_cgpa = str(student.cgpa)

        # 9. Interviews are tied to a verified application and its database job.
        if isinstance(interviews_list, list):
            ats_roles = {
                RoleName.STUDENT,
                RoleName.RECRUITER,
                RoleName.ADMIN,
            }
            if principal.active_role not in ats_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorised to synchronize interview records.",
                )
            own_roll = authenticated_student.roll_number.strip().upper() if authenticated_student else ""
            for record in interviews_list:
                if not isinstance(record, dict):
                    raise HTTPException(status_code=400, detail="Invalid interview record.")
                interview_id = str(record.get("id", "")).strip()
                application_id = str(record.get("applicationId", "")).strip()
                if not interview_id or len(interview_id) > 48:
                    raise HTTPException(status_code=400, detail="Invalid interview identifier.")

                application = await db.get(PortalJobApplicationRecord, application_id)
                if application is None:
                    raise HTTPException(status_code=404, detail="Application not found.")
                try:
                    job_uuid = uuid.UUID(application.job_id)
                except ValueError:
                    raise HTTPException(status_code=404, detail="Job posting not found.")
                job = await db.get(JobPosting, job_uuid)
                if job is None:
                    raise HTTPException(status_code=404, detail="Job posting not found.")
                if principal.active_role == RoleName.RECRUITER and job.created_by != principal.user.id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You are not authorised to modify this interview.",
                    )

                student = (
                    await db.execute(
                        select(Student).where(Student.roll_number == application.student_roll.strip().upper())
                    )
                ).scalar_one_or_none()
                if student is None:
                    raise HTTPException(status_code=404, detail="Student profile not found.")
                if (
                    principal.active_role == RoleName.STUDENT
                    and application.student_roll.strip().upper() != own_roll
                ):
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Students may only synchronize their own offers.",
                    )
                domain_application = (
                    await db.execute(
                        select(JobApplication).where(
                            JobApplication.job_id == job.id,
                            JobApplication.student_id == student.id,
                        )
                    )
                ).scalar_one_or_none()
                if domain_application is None:
                    raise HTTPException(status_code=409, detail="Application is not verified.")
                if (
                    principal.active_role == RoleName.STUDENT
                    and application.student_roll.strip().upper() != own_roll
                ):
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Students may only synchronize their own interviews.",
                    )

                status_value = str(record.get("status", "SCHEDULED")).strip().upper()
                if status_value not in {item.value for item in InterviewStatus}:
                    raise HTTPException(status_code=400, detail="Invalid interview status.")
                existing_interview = await db.get(PortalInterviewRecord, interview_id)
                if existing_interview and existing_interview.application_id != application.id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You are not authorised to modify this interview.",
                    )

                if existing_interview is None:
                    if principal.active_role == RoleName.STUDENT:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="Students cannot create interview records.",
                        )
                    if status_value != InterviewStatus.SCHEDULED.value:
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail="New interviews must start in SCHEDULED status.",
                        )
                    if not is_application_transition_allowed(
                        domain_application.status,
                        ApplicationStatus.INTERVIEW_SCHEDULED,
                    ):
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail="Cannot schedule an interview for this application status.",
                        )
                    try:
                        scheduled_at = datetime.fromisoformat(
                            str(record.get("scheduledAt", "")).replace("Z", "+00:00")
                        )
                        round_type = InterviewRoundType(str(record.get("roundType", "TECHNICAL_1")))
                        mode = InterviewMode(str(record.get("mode", "ONLINE_MEET")))
                        round_number = int(record.get("roundNumber", 1))
                    except (TypeError, ValueError):
                        raise HTTPException(status_code=400, detail="Invalid interview schedule details.")
                    if scheduled_at.tzinfo is None:
                        scheduled_at = scheduled_at.replace(tzinfo=timezone.utc)
                    if round_number < 1 or round_number > 6:
                        raise HTTPException(
                            status_code=400, detail="Interview round must be between 1 and 6."
                        )

                    active_interviews = (
                        (
                            await db.execute(
                                select(PortalInterviewRecord).where(
                                    PortalInterviewRecord.student_roll == student.roll_number,
                                    PortalInterviewRecord.status.in_(["SCHEDULED", "CONFIRMED"]),
                                )
                            )
                        )
                        .scalars()
                        .all()
                    )
                    for active_interview in active_interviews:
                        try:
                            other_at = datetime.fromisoformat(
                                active_interview.scheduled_at.replace("Z", "+00:00")
                            )
                        except ValueError:
                            continue
                        if other_at.tzinfo is None:
                            other_at = other_at.replace(tzinfo=timezone.utc)
                        if abs((scheduled_at - other_at).total_seconds()) < 45 * 60:
                            raise HTTPException(
                                status_code=409,
                                detail="BRULE-31: Student already has an active interview scheduled within 45 minutes of this slot.",
                            )

                    student_user = await db.get(User, student.user_id)
                    if student_user is None:
                        raise HTTPException(status_code=404, detail="Student profile not found.")
                    db.add(
                        PortalInterviewRecord(
                            id=interview_id,
                            application_id=application.id,
                            student_roll=student.roll_number,
                            student_name=student_user.full_name,
                            company_name=job.company_name,
                            job_title=job.title,
                            round_number=round_number,
                            round_type=round_type.value,
                            mode=mode.value,
                            scheduled_at=scheduled_at.isoformat(),
                            meeting_link=str(record.get("meetingLink", ""))[:255],
                            panelist_name=str(record.get("panelistName", ""))[:160],
                            status=InterviewStatus.SCHEDULED.value,
                            notes=None,
                        )
                    )
                    if domain_application.status in {
                        ApplicationStatus.APPLIED,
                        ApplicationStatus.SHORTLISTED,
                    }:
                        domain_application.status = ApplicationStatus.INTERVIEW_SCHEDULED
                        application.status = ApplicationStatus.INTERVIEW_SCHEDULED.value
                    continue

                if status_value != existing_interview.status:
                    if principal.active_role == RoleName.STUDENT:
                        if not (
                            existing_interview.status == InterviewStatus.SCHEDULED.value
                            and status_value == InterviewStatus.CONFIRMED.value
                        ):
                            raise HTTPException(
                                status_code=status.HTTP_403_FORBIDDEN,
                                detail="Students may only confirm their own scheduled interviews.",
                            )
                    elif not is_interview_transition_allowed(
                        InterviewStatus(existing_interview.status),
                        InterviewStatus(status_value),
                    ):
                        raise HTTPException(
                            status_code=409,
                            detail="Invalid interview status transition.",
                        )
                    existing_interview.status = status_value

        # 10. Only the owning recruiter may issue a new offer. Students may only
        # accept or decline their own existing offer.

        if isinstance(offers_list, list):
            ats_roles = {
                RoleName.STUDENT,
                RoleName.RECRUITER,
                RoleName.ADMIN,
            }
            if principal.active_role not in ats_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorised to synchronize offer records.",
                )
            own_roll = authenticated_student.roll_number.strip().upper() if authenticated_student else ""
            for record in offers_list:
                if not isinstance(record, dict):
                    raise HTTPException(status_code=400, detail="Invalid offer record.")
                offer_id = str(record.get("id", "")).strip()
                application_id = str(record.get("applicationId", "")).strip()
                if not offer_id or len(offer_id) > 48:
                    raise HTTPException(status_code=400, detail="Invalid offer identifier.")
                application = await db.get(PortalJobApplicationRecord, application_id)
                if application is None:
                    raise HTTPException(status_code=404, detail="Application not found.")
                try:
                    job_uuid = uuid.UUID(application.job_id)
                except ValueError:
                    raise HTTPException(status_code=404, detail="Job posting not found.")
                job = await db.get(JobPosting, job_uuid)
                if job is None:
                    raise HTTPException(status_code=404, detail="Job posting not found.")
                if principal.active_role == RoleName.RECRUITER and job.created_by != principal.user.id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You are not authorised to modify this offer.",
                    )
                student = (
                    await db.execute(
                        select(Student).where(Student.roll_number == application.student_roll.strip().upper())
                    )
                ).scalar_one_or_none()
                if student is None:
                    raise HTTPException(status_code=404, detail="Student profile not found.")
                domain_application = (
                    await db.execute(
                        select(JobApplication).where(
                            JobApplication.job_id == job.id,
                            JobApplication.student_id == student.id,
                        )
                    )
                ).scalar_one_or_none()
                if domain_application is None:
                    raise HTTPException(status_code=409, detail="Application is not verified.")

                status_value = str(record.get("status", "ISSUED")).strip().upper()
                if status_value not in {item.value for item in OfferStatus}:
                    raise HTTPException(status_code=400, detail="Invalid offer status.")
                existing_offer = await db.get(PortalOfferLetterRecord, offer_id)
                if existing_offer and existing_offer.application_id != application.id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You are not authorised to modify this offer.",
                    )

                if existing_offer is None:
                    if principal.active_role == RoleName.STUDENT:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="Students cannot create offer records.",
                        )
                    if status_value != OfferStatus.ISSUED.value:
                        raise HTTPException(
                            status_code=409,
                            detail="New offers must start in ISSUED status.",
                        )
                    if not is_application_transition_allowed(
                        domain_application.status,
                        ApplicationStatus.OFFERED,
                    ):
                        raise HTTPException(
                            status_code=409,
                            detail="Cannot issue an offer for this application status.",
                        )
                    existing_for_application = (
                        await db.execute(
                            select(PortalOfferLetterRecord.id).where(
                                PortalOfferLetterRecord.application_id == application.id
                            )
                        )
                    ).first()
                    if existing_for_application:
                        raise HTTPException(
                            status_code=409, detail="An offer already exists for this application."
                        )
                    try:
                        ctc_lpa = float(record.get("ctcLpa", 0))
                    except (TypeError, ValueError):
                        raise HTTPException(status_code=400, detail="Invalid offer compensation.")
                    if ctc_lpa <= 0 or ctc_lpa > 200:
                        raise HTTPException(
                            status_code=400, detail="Offer compensation must be between 0 and 200 LPA."
                        )
                    offer_code = str(record.get("offerCode", offer_id)).strip()
                    if not offer_code or len(offer_code) > 48:
                        raise HTTPException(status_code=400, detail="Invalid offer code.")
                    existing_code = (
                        await db.execute(
                            select(PortalOfferLetterRecord.id).where(
                                PortalOfferLetterRecord.offer_code == offer_code
                            )
                        )
                    ).first()
                    if existing_code:
                        raise HTTPException(status_code=409, detail="Offer code already exists.")
                    student_user = await db.get(User, student.user_id)
                    if student_user is None:
                        raise HTTPException(status_code=404, detail="Student profile not found.")
                    db.add(
                        PortalOfferLetterRecord(
                            id=offer_id,
                            offer_code=offer_code,
                            application_id=application.id,
                            student_roll=student.roll_number,
                            student_name=student_user.full_name,
                            company_name=job.company_name,
                            role_title=job.title,
                            role_type=job.role_type.value,
                            ctc_lpa=ctc_lpa,
                            joining_date=str(record.get("joiningDate", ""))[:32],
                            expires_at=str(record.get("expiresAt", ""))[:32],
                            status=OfferStatus.ISSUED.value,
                            remarks=None,
                        )
                    )
                    if domain_application.status != ApplicationStatus.OFFERED:
                        domain_application.status = ApplicationStatus.OFFERED
                    application.status = ApplicationStatus.OFFERED.value
                    continue

                if status_value == existing_offer.status:
                    if (
                        status_value == OfferStatus.ACCEPTED.value
                        and principal.active_role == RoleName.STUDENT
                        and existing_offer.student_roll.strip().upper() == own_roll
                    ):
                        student = await lock_student_for_placement_policy(db, student.id)
                        if await student_has_other_accepted_offer(
                            db,
                            student,
                            accepted_offer_code=existing_offer.offer_code,
                        ):
                            raise HTTPException(
                                status_code=status.HTTP_409_CONFLICT,
                                detail=BRULE35_CONFLICT_DETAIL,
                            )

                        if not is_application_transition_allowed(
                            ApplicationStatus(application.status),
                            ApplicationStatus.OFFER_ACCEPTED,
                        ):
                            raise HTTPException(
                                status_code=status.HTTP_409_CONFLICT,
                                detail="Invalid application status transition for offer acceptance.",
                            )
                        application.status = ApplicationStatus.OFFER_ACCEPTED.value
                        domain_application.status = ApplicationStatus.OFFER_ACCEPTED
                        student.is_placed = True
                        await decline_other_issued_full_time_offers(
                            db,
                            student,
                            accepted_offer_code=existing_offer.offer_code,
                        )
                    continue
                if not is_offer_transition_allowed(
                    OfferStatus(existing_offer.status),
                    OfferStatus(status_value),
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Invalid offer status transition.",
                    )
                if principal.active_role != RoleName.STUDENT:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Only the student may respond to an issued offer.",
                    )
                if (
                    existing_offer.student_roll.strip().upper() != own_roll
                    or existing_offer.status != OfferStatus.ISSUED.value
                    or status_value not in {OfferStatus.ACCEPTED.value, OfferStatus.DECLINED.value}
                ):
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You are not authorised to respond to this offer.",
                    )
                if status_value == OfferStatus.ACCEPTED.value:
                    student = await lock_student_for_placement_policy(db, student.id)
                    if await student_has_placement_lock(db, student):
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail=BRULE35_CONFLICT_DETAIL,
                        )
                    if not is_application_transition_allowed(
                        ApplicationStatus(application.status),
                        ApplicationStatus.OFFER_ACCEPTED,
                    ):
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail="Invalid application status transition for offer acceptance.",
                        )
                    application.status = ApplicationStatus.OFFER_ACCEPTED.value
                    domain_application.status = ApplicationStatus.OFFER_ACCEPTED
                existing_offer.status = status_value
                existing_offer.remarks = str(record.get("remarks", ""))[:1000] or None
                if status_value == OfferStatus.ACCEPTED.value:
                    student.is_placed = True
                    await decline_other_issued_full_time_offers(
                        db,
                        student,
                        accepted_offer_code=existing_offer.offer_code,
                    )

        for app_record, requested_status in pending_student_acceptances:
            accepted_offer = (
                await db.execute(
                    select(PortalOfferLetterRecord)
                    .where(
                        PortalOfferLetterRecord.application_id == app_record.id,
                        PortalOfferLetterRecord.student_roll == own_roll,
                        PortalOfferLetterRecord.status.in_(("ACCEPTED", "OFFER_ACCEPTED")),
                    )
                    .limit(1)
                )
            ).scalar_one_or_none()

            if not accepted_offer:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only a student response to their own offer may update application status.",
                )

            if not is_application_transition_allowed(
                ApplicationStatus(app_record.status),
                ApplicationStatus(requested_status),
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Invalid application status transition for offer acceptance.",
                )

            if authenticated_student is None:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only a student may synchronize accepted offer state.",
                )

            student = await lock_student_for_placement_policy(db, authenticated_student.id)
            if await student_has_other_accepted_offer(
                db,
                student,
                accepted_offer_code=accepted_offer.offer_code,
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=BRULE35_CONFLICT_DETAIL,
                )

            app_record.status = requested_status
            student.is_placed = True

            await decline_other_issued_full_time_offers(
                db,
                student,
                accepted_offer_code=accepted_offer.offer_code,
            )

            domain_application = (
                await db.execute(
                    select(JobApplication)
                    .join(Student, JobApplication.student_id == Student.id)
                    .where(
                        JobApplication.job_id == uuid.UUID(app_record.job_id),
                        Student.roll_number == own_roll,
                    )
                )
            ).scalar_one_or_none()

            if domain_application is not None:
                domain_application.status = ApplicationStatus.OFFER_ACCEPTED

        if isinstance(apps_list, list):
            for record in apps_list:
                application_id = str(record.get("id", "")).strip()
                application = await db.get(PortalJobApplicationRecord, application_id)
                if application is None:
                    continue

                if application.status == ApplicationStatus.INTERVIEW_SCHEDULED.value:
                    scheduled_interview = (
                        await db.execute(
                            select(PortalInterviewRecord.id).where(
                                PortalInterviewRecord.application_id == application.id,
                                PortalInterviewRecord.status != InterviewStatus.CANCELLED.value,
                            )
                        )
                    ).first()
                    if scheduled_interview is None:
                        raise HTTPException(
                            status_code=409,
                            detail="An interview must exist before an application can enter INTERVIEW_SCHEDULED status.",
                        )

                if application.id in applications_entering_offered:
                    issued_offer = (
                        await db.execute(
                            select(PortalOfferLetterRecord.id).where(
                                PortalOfferLetterRecord.application_id == application.id,
                                PortalOfferLetterRecord.status == OfferStatus.ISSUED.value,
                            )
                        )
                    ).first()
                    if issued_offer is None:
                        raise HTTPException(
                            status_code=409,
                            detail="An issued offer must exist before an application can enter OFFERED status.",
                        )

        # 10. Per-roll scorecard metadata & global supplementary config
        roll_docs_key = f"STUDENT_DOCS::{normalized_roll}"
        roll_docs_row = (
            await db.execute(
                select(PortalStateSnapshot).where(PortalStateSnapshot.scope_key == roll_docs_key)
            )
        ).scalar_one_or_none()
        if "resumes" in payload.snapshot or "marksheet" in payload.snapshot:
            roll_docs_payload = (
                dict(roll_docs_row.payload)
                if roll_docs_row and isinstance(roll_docs_row.payload, dict)
                else {"resumes": [], "marksheet": None}
            )
            if "resumes" in payload.snapshot:
                roll_docs_payload["resumes"] = roll_resumes or []
            if "marksheet" in payload.snapshot:
                roll_docs_payload["marksheet"] = roll_marksheet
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

        # Examiner availability is managed exclusively through dedicated
        # availability and booking endpoints. Generic portal sync must never
        # accept client-supplied examinerSlots, even from staff users.
        #
        # Leaving this key out of snap_copy preserves the authoritative
        # server-side compatibility pool during the final snapshot merge.
        snap_copy.pop("examinerSlots", None)

        if "questionBank" in snap_copy and not isinstance(snap_copy["questionBank"], list):
            raise HTTPException(status_code=400, detail="questionBank must be a list.")
        if "registrations" in snap_copy and not isinstance(snap_copy["registrations"], list):
            raise HTTPException(status_code=400, detail="registrations must be a list.")
        if "jobs" in snap_copy and not isinstance(snap_copy["jobs"], list):
            raise HTTPException(status_code=400, detail="jobs must be a list.")
        if "auditLogs" in snap_copy and not isinstance(snap_copy["auditLogs"], list):
            raise HTTPException(status_code=400, detail="auditLogs must be a list.")

        if "trainingStagesByRoll" in snap_copy and not isinstance(snap_copy["trainingStagesByRoll"], dict):
            raise HTTPException(status_code=400, detail="trainingStagesByRoll must be an object.")

        if principal.active_role == RoleName.RECRUITER and "jobs" in snap_copy:
            old_jobs = (
                snap_row.payload.get("jobs", []) if snap_row and isinstance(snap_row.payload, dict) else []
            )
            old_by_id = {
                str(job.get("id")): job for job in old_jobs if isinstance(job, dict) and job.get("id")
            }
            verified_jobs = []
            for incoming_job in snap_copy["jobs"]:
                if not isinstance(incoming_job, dict) or not incoming_job.get("id"):
                    raise HTTPException(status_code=400, detail="Invalid job snapshot record.")
                job_copy = dict(incoming_job)
                job_id = str(job_copy["id"])
                try:
                    job_uuid = uuid.UUID(job_id)
                except ValueError:
                    prior = old_by_id.get(job_id)
                    if (
                        prior
                        and str(prior.get("postedByEmail", "")).strip().lower()
                        != principal.user.email.lower()
                    ):
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="You are not authorised to modify this job.",
                        )
                else:
                    persisted_job = await db.get(JobPosting, job_uuid)
                    if persisted_job and persisted_job.created_by != principal.user.id:
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail="You are not authorised to modify this job.",
                        )
                    if persisted_job is None and job_id in old_by_id:
                        prior = old_by_id[job_id]
                        if (
                            str(prior.get("postedByEmail", "")).strip().lower()
                            != principal.user.email.lower()
                        ):
                            raise HTTPException(
                                status_code=status.HTTP_403_FORBIDDEN,
                                detail="You are not authorised to modify this job.",
                            )
                job_copy["postedByEmail"] = principal.user.email
                verified_jobs.append(job_copy)
            preserved_jobs = [
                job
                for job in old_jobs
                if isinstance(job, dict)
                and str(job.get("postedByEmail", "")).strip().lower() != principal.user.email.strip().lower()
            ]
            snap_copy["jobs"] = verified_jobs + preserved_jobs

        for key in ("questionBank", "registrations", "jobs", "auditLogs"):
            if key in snap_copy and any(not isinstance(item, dict) for item in snap_copy[key]):
                raise HTTPException(status_code=400, detail=f"{key} entries must be objects.")

        old_bank = snap_row.payload.get("questionBank") if snap_row and isinstance(snap_row.payload, dict) else None
        if "questionBank" in snap_copy and snap_copy["questionBank"] != old_bank:
            await mirror_question_bank(db, snap_copy["questionBank"])

        if snap_row is None:
            db.add(PortalStateSnapshot(scope_key="GLOBAL_PORTAL_STATE", payload=snap_copy))
        else:
            current_payload = dict(snap_row.payload) if isinstance(snap_row.payload, dict) else {}
            current_payload.update(snap_copy)
            snap_row.payload = current_payload

    await db.flush()
    return {"status": "persisted", "student_roll": normalized_roll}


class BookExaminerSlotRequest(BaseModel):
    pass


@router.post("/examiner-slots/availability/bulk")
async def create_examiner_availability(
    request: BulkExaminerAvailabilityRequest,
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Create examiner availability without creating student appointments."""

    if str(principal.user.approval_status).upper() != "APPROVED":
        raise HTTPException(
            status_code=403,
            detail="Your account must be approved.",
        )

    # Use the same lock order as booking, approval and clearing.
    await db.execute(
        pg_insert(PortalStateSnapshot)
        .values(
            scope_key="GLOBAL_PORTAL_STATE",
            payload={},
        )
        .on_conflict_do_nothing(index_elements=[PortalStateSnapshot.scope_key])
    )

    snapshot = (
        await db.execute(
            select(PortalStateSnapshot)
            .where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
            .with_for_update()
        )
    ).scalar_one()

    planned = []
    seen_ids = set()
    seen_examiner_slots = set()

    # Validate the complete batch before inserting anything.
    for row_number, item in enumerate(request.slots, start=1):
        slot_id = item.id.strip()
        examiner_email = item.instructor_email.strip().lower()
        date_value = item.date.strip()
        slot_time = item.slot_time.strip()
        if not slot_id:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: availability ID cannot be blank.",
            )
        if slot_id in seen_ids:
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: duplicate availability ID.",
            )

        try:
            parsed_date = datetime.strptime(
                date_value,
                "%Y-%m-%d",
            ).date()

            if parsed_date.strftime("%Y-%m-%d") != date_value:
                raise ValueError()
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: date must be YYYY-MM-DD.",
            )

        if parsed_date < datetime.now(timezone.utc).date():
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: past dates are not allowed.",
            )

        if not slot_time:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: slot time is required.",
            )
        slot_range = require_slot_time(slot_time, row_number)

        examiner = (
            await db.execute(
                select(User)
                .join(UserRole, UserRole.user_id == User.id)
                .join(Role, Role.id == UserRole.role_id)
                .where(
                    func.lower(User.email) == examiner_email,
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
                detail=f"Row {row_number}: examiner is inactive or not approved.",
            )

        examiner_name = str(examiner.full_name or "").strip()

        if not examiner_name:
            raise HTTPException(
                status_code=422,
                detail=f"Row {row_number}: examiner name is missing.",
            )

        examiner_key = (
            examiner.email.strip().lower(),
            date_value,
            slot_time.casefold(),
        )

        if examiner_key in seen_examiner_slots:
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: duplicate examiner date/time.",
            )

        seen_ids.add(slot_id)
        seen_examiner_slots.add(examiner_key)

        # An ID must never overwrite an existing appointment or availability.
        existing_id = await db.get(
            OneOnOneSlotRecordModel,
            slot_id,
        )

        if existing_id is not None:
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: availability ID already exists.",
            )

        # Prevent duplicate availability or conflicts with active appointments.
        existing_time = (
            (
                await db.execute(
                    select(OneOnOneSlotRecordModel)
                    .where(
                        func.lower(OneOnOneSlotRecordModel.instructor_email)
                        == examiner.email.strip().lower(),
                        OneOnOneSlotRecordModel.date == date_value,
                        func.upper(OneOnOneSlotRecordModel.status).in_(
                            ["OPEN", "REQUESTED", "ALLOTTED", "SCHEDULED"]
                        ),
                    )
                    .with_for_update()
                )
            )
            .scalars()
            .all()
        )

        busy_times = [row.slot_time for row in existing_time] + [
            other["slot_time"]
            for other in planned
            if other["instructor_email"] == examiner_key[0] and other["date"] == date_value
        ]
        if any(busy.casefold() == slot_time.casefold() for busy in busy_times) or overlaps_any(
            slot_range, busy_times
        ):
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: examiner already has availability or an appointment at this time.",
            )

        planned.append(
            {
                "id": slot_id,
                "date": date_value,
                "slot_time": slot_time,
                "instructor": examiner_name,
                "instructor_email": examiner.email.strip().lower(),
            }
        )

    # All rows are valid. Persist normalized availability records.
    response_slots = []

    for item in planned:
        record = OneOnOneSlotRecordModel(
            id=item["id"],
            student_email=None,
            student_name=None,
            date=item["date"],
            slot_time=item["slot_time"],
            instructor=item["instructor"],
            instructor_email=item["instructor_email"],
            status="OPEN",
        )
        db.add(record)

        response_slots.append(
            {
                "id": item["id"],
                "instructor": item["instructor"],
                "instructorEmail": item["instructor_email"],
                "date": item["date"],
                "slotTime": item["slot_time"],
                "status": "OPEN",
            }
        )

    # Maintain the compatibility pool for existing booking workflows.
    payload = dict(snapshot.payload) if isinstance(snapshot.payload, dict) else {}

    existing_slots = payload.get("examinerSlots", [])
    if not isinstance(existing_slots, list):
        existing_slots = []

    # Build a new list: changing the stored one in place hides the change from SQLAlchemy.
    payload["examinerSlots"] = [*existing_slots, *response_slots]
    snapshot.payload = payload

    await db.flush()

    await record_audit_event(
        db,
        action="EXAMINER_AVAILABILITY_BULK_CREATED",
        entity_type="EXAMINER_AVAILABILITY_BULK",
        entity_id=str(uuid.uuid4()),
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        after_state={
            "created": len(response_slots),
            "slots": response_slots,
        },
    )

    return {
        "status": "created",
        "created": len(response_slots),
        "slots": response_slots,
    }


@router.delete("/examiner-slots/open")
async def clear_open_examiner_slots(
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Delete OPEN availability only; preserve all appointment records."""

    if str(principal.user.approval_status).upper() != "APPROVED":
        raise HTTPException(
            status_code=403,
            detail="Your account must be approved.",
        )

    # Lock the snapshot first, matching the booking endpoint's lock order.
    snapshot = (
        await db.execute(
            select(PortalStateSnapshot)
            .where(PortalStateSnapshot.scope_key == "GLOBAL_PORTAL_STATE")
            .with_for_update()
        )
    ).scalar_one_or_none()

    # Lock and retrieve only OPEN normalized records.
    open_records = (
        (
            await db.execute(
                select(OneOnOneSlotRecordModel)
                .where(func.upper(OneOnOneSlotRecordModel.status) == "OPEN")
                .with_for_update()
            )
        )
        .scalars()
        .all()
    )

    deleted_count = len(open_records)

    for record in open_records:
        await db.delete(record)

    removed_from_pool_count = 0

    # Remove OPEN entries from the compatibility snapshot as well.
    if snapshot is not None and isinstance(snapshot.payload, dict):
        payload = dict(snapshot.payload)
        slots = payload.get("examinerSlots")

        if isinstance(slots, list):
            retained_slots = []

            for slot in slots:
                if isinstance(slot, dict) and str(slot.get("status", "OPEN")).upper() == "OPEN":
                    removed_from_pool_count += 1
                else:
                    retained_slots.append(slot)

            payload["examinerSlots"] = retained_slots
            snapshot.payload = payload

    await db.flush()

    return {
        "status": "cleared",
        "deleted_count": deleted_count,
        "removed_from_pool_count": removed_from_pool_count,
    }


class VivaCandidateOut(BaseModel):
    userId: str
    studentName: str
    studentEmail: str
    studentRoll: str
    status: Literal["NOT_BOOKED", "REQUESTED", "SCHEDULED", "COMPLETED"]
    date: Optional[str]
    slotTime: Optional[str]
    instructor: Optional[str]
    isPlacementReady: Optional[bool]


@router.get("/viva-candidates", response_model=list[VivaCandidateOut])
async def get_viva_candidates(
    principal: CurrentPrincipal = Depends(require_roles(RoleName.PLACEMENT_COORDINATOR, RoleName.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    """The "Viva details" list: only students who meet every viva condition (BRULE-05)."""
    return await list_viva_candidates(db)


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

    student = (
        await db.execute(select(Student).where(Student.user_id == principal.user.id))
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    blockers = await viva_booking_blockers(db, student, student_email)
    if blockers:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"message": "You cannot book a viva yet.", "reasons": blockers},
        )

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

    # The availability slot must already exist in the normalized table.
    # Lock it so two students cannot book it concurrently.
    normalized_slot = (
        await db.execute(
            select(OneOnOneSlotRecordModel).where(OneOnOneSlotRecordModel.id == slot_id).with_for_update()
        )
    ).scalar_one_or_none()

    if normalized_slot is None:
        raise HTTPException(
            status_code=409,
            detail="This availability slot is no longer available. Please refresh and try again.",
        )

    if str(normalized_slot.status).upper() != "OPEN":
        raise HTTPException(
            status_code=409,
            detail="This slot has already been booked or allotted. Please choose another open slot.",
        )

    if normalized_slot.student_email or normalized_slot.student_name:
        raise HTTPException(
            status_code=409,
            detail="This slot is already assigned to a student.",
        )

    # Verify that the normalized record still matches the availability
    # displayed in the shared pool.
    if (
        normalized_slot.date != str(target.get("date", "")).strip()
        or normalized_slot.slot_time != str(target.get("slotTime", "")).strip()
        or str(normalized_slot.instructor_email or "").strip().lower()
        != str(target.get("instructorEmail", "")).strip().lower()
    ):
        raise HTTPException(
            status_code=409,
            detail="This availability slot has changed. Please refresh and try again.",
        )

    # Check for another active appointment with this examiner
    # at the same date and time. Exclude the slot being booked.
    conflicting_slot = (
        (
            await db.execute(
                select(OneOnOneSlotRecordModel)
                .where(
                    OneOnOneSlotRecordModel.id != slot_id,
                    func.lower(OneOnOneSlotRecordModel.instructor_email)
                    == str(target.get("instructorEmail", "")).strip().lower(),
                    OneOnOneSlotRecordModel.date == normalized_slot.date,
                    OneOnOneSlotRecordModel.slot_time == normalized_slot.slot_time,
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

    # Update the existing normalized availability record.
    normalized_slot.student_email = student_email
    normalized_slot.student_name = student_name
    normalized_slot.status = "REQUESTED"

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
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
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

    # The normalized appointment must already exist because it was
    # created when availability was uploaded and updated when booked.
    normalized_slot = (
        await db.execute(
            select(OneOnOneSlotRecordModel).where(OneOnOneSlotRecordModel.id == slot_id).with_for_update()
        )
    ).scalar_one_or_none()

    if normalized_slot is None:
        raise HTTPException(
            status_code=409,
            detail="The normalized appointment for this booking was not found.",
        )

    # Confirm that the normalized record is the same booking being approved.
    if (
        str(normalized_slot.status).upper() != "REQUESTED"
        or str(normalized_slot.student_email or "").strip().lower() != student_email
        or str(normalized_slot.instructor_email or "").strip().lower() != instructor_email
        or normalized_slot.date != date
        or normalized_slot.slot_time != slot_time
    ):
        raise HTTPException(
            status_code=409,
            detail="The normalized appointment does not match this booking.",
        )

    student = (
        await db.execute(
            select(Student)
            .join(User, Student.user_id == User.id)
            .where(func.lower(User.email) == student_email)
        )
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(status_code=404, detail="Student record not found.")
    blockers = await viva_booking_blockers(db, student, student_email, has_viva=True)
    if blockers:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This student is not eligible for a viva yet. Still needed: {' '.join(blockers)}",
        )

    # Prevent another active appointment for the same examiner and time.
    conflicting_slot = (
        (
            await db.execute(
                select(OneOnOneSlotRecordModel)
                .where(
                    OneOnOneSlotRecordModel.id != slot_id,
                    func.lower(OneOnOneSlotRecordModel.instructor_email) == instructor_email,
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

    # Approve the existing appointment. Do not create another record.
    normalized_slot.status = "ALLOTTED"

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
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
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
        slot_range = require_slot_time(slot_time, row_number)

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

        blockers = await viva_booking_blockers(
            db, student, normalized_student_email, has_viva=bool(existing_rows)
        )
        if blockers:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Row {row_number}: student is not eligible for a viva yet. "
                    f"Still needed: {' '.join(blockers)}"
                ),
            )

        # A student-requested appointment cannot be directly reassigned.
        requested_rows = [record for record in existing_rows if str(record.status).upper() == "REQUESTED"]

        if requested_rows:
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: student already has a requested session.",
            )

        # Permit reassignment of one unevaluated ALLOTTED appointment
        # or one legacy SCHEDULED appointment.
        reassignable_rows = [
            record for record in existing_rows if str(record.status).upper() in {"ALLOTTED", "SCHEDULED"}
        ]

        if len(reassignable_rows) > 1:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Row {row_number}: student has multiple allotted or "
                    "legacy scheduled sessions. Resolve them first."
                ),
            )

        existing = reassignable_rows[0] if reassignable_rows else None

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
                        f"Row {row_number}: this appointment already has "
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
                        OneOnOneSlotRecordModel.status.in_(["OPEN", "REQUESTED", "ALLOTTED", "SCHEDULED"]),
                    )
                    .with_for_update()
                )
            )
            .scalars()
            .all()
        )

        busy_times = [
            conflict.slot_time
            for conflict in conflicts
            if conflict.id != (existing.id if existing else None)
            # An open slot at exactly this time is the one being allotted.
            and not (conflict.status == "OPEN" and conflict.slot_time.casefold() == slot_time.casefold())
        ] + [
            other_time
            for other_examiner, other_date, other_time in seen_examiner_slots
            if (other_examiner, other_date) == examiner_key[:2] and other_time != examiner_key[2]
        ]
        if any(busy.casefold() == slot_time.casefold() for busy in busy_times) or overlaps_any(
            slot_range, busy_times
        ):
            raise HTTPException(
                status_code=409,
                detail=f"Row {row_number}: examiner already has a session at this date and time.",
            )

        availability = (
            (
                await db.execute(
                    select(OneOnOneSlotRecordModel)
                    .where(
                        func.lower(OneOnOneSlotRecordModel.instructor_email) == normalized_examiner_email,
                        OneOnOneSlotRecordModel.date == date_value,
                        func.lower(OneOnOneSlotRecordModel.slot_time) == slot_time.casefold(),
                        func.upper(OneOnOneSlotRecordModel.status) == "OPEN",
                    )
                    .with_for_update()
                )
            )
            .scalars()
            .first()
        )

        planned.append(
            {
                "existing": existing,
                "availability": availability,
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
    payload = dict(snapshot.payload) if isinstance(snapshot.payload, dict) else {}
    snapshot_slots = list(payload.get("examinerSlots") or [])
    availability_consumed = False

    for item in planned:
        existing = item["existing"]
        availability = item["availability"]

        # Preserve the existing appointment ID when reassigning a student.
        # If a separate OPEN availability exists at the new time, retire it.
        if existing is not None and availability is not None:
            await db.delete(availability)
            snapshot_slots = [
                entry
                for entry in snapshot_slots
                if not (isinstance(entry, dict) and str(entry.get("id")) == availability.id)
            ]
            availability_consumed = True

        slot = existing or availability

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
        slot.status = "ALLOTTED"

        # Convert reused OPEN availability into an allotted pool entry.
        if availability is not None and existing is None:
            matching_index = next(
                (
                    index
                    for index, entry in enumerate(snapshot_slots)
                    if isinstance(entry, dict) and str(entry.get("id")) == availability.id
                ),
                None,
            )

            allotted_entry = {
                "id": slot.id,
                "instructor": item["instructor"],
                "instructorEmail": item["instructor_email"],
                "date": item["date"],
                "slotTime": item["slot_time"],
                "status": "ALLOTTED",
                "requestedByEmail": item["student_email"],
                "requestedByName": item["student_name"],
            }

            if matching_index is not None:
                snapshot_slots[matching_index] = allotted_entry
            else:
                snapshot_slots.append(allotted_entry)

            availability_consumed = True

        response_slots.append(
            {
                "id": slot.id,
                "studentEmail": item["student_email"],
                "studentName": item["student_name"],
                "date": item["date"],
                "slotTime": item["slot_time"],
                "instructor": item["instructor"],
                "instructorEmail": item["instructor_email"],
                "status": "ALLOTTED",
            }
        )

    if availability_consumed:
        payload["examinerSlots"] = snapshot_slots
        snapshot.payload = payload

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
        RoleName.PLACEMENT_COORDINATOR,
        RoleName.ADMIN,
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
        RoleName.PLACEMENT_COORDINATOR,
        RoleName.ADMIN,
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
