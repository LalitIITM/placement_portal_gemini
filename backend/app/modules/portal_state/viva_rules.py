"""Who may have the one-on-one viva (BRULE-05, BRULE-07, FR-09.3).

Booking, confirming, bulk allotment and the staff "Viva details" list all use these rules.
The student's own progress page repeats them in computeTrainingAndActivityProgress
(frontend/src/App.tsx). Change both together.
"""

from collections import defaultdict
from collections.abc import Iterable
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.iam.models import User
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    OneOnOneSlotRecordModel,
    PortalExaminerEvaluationRecord,
    StudentTrainingStageRecord,
)
from app.modules.student.models import Student

INDIA = timezone(timedelta(hours=5, minutes=30))
ACTIVITY_POINT_VALID_DAYS = 180  # BRULE-16

ACTIVE_SLOT_STATUSES = {"REQUESTED", "ALLOTTED", "SCHEDULED"}

# Activity id -> (table, domain, points), from ACTIVITY_CATALOG in frontend/src/data/seedCatalog.ts.
ACTIVITIES = {
    "T1-DBMS-1": ("TABLE_1", "COMMON", 1),
    "T1-DBMS-2": ("TABLE_1", "COMMON", 1),
    "T1-DBMS-3": ("TABLE_1", "COMMON", 2),
    "T1-PDSA-1": ("TABLE_1", "COMMON", 1),
    "T1-PDSA-2": ("TABLE_1", "COMMON", 2),
    "T1-PDSA-3": ("TABLE_1", "COMMON", 4),
    "T1-SYS-1": ("TABLE_1", "COMMON", 3),
    "T1-CLD-1": ("TABLE_1", "COMMON", 3),
    "T21-JAVA-1": ("TABLE_2", "SOFTWARE_DEVELOPMENT", 1),
    "T21-JAVA-2": ("TABLE_2", "SOFTWARE_DEVELOPMENT", 4),
    "T21-MAD-1": ("TABLE_2", "SOFTWARE_DEVELOPMENT", 5),
    "T21-LNX-1": ("TABLE_2", "SOFTWARE_DEVELOPMENT", 10),
    "T21-SWE-1": ("TABLE_2", "SOFTWARE_DEVELOPMENT", 5),
    "T22-KAG-1": ("TABLE_2", "DATA_SCIENCE", 5),
    "T22-KAG-2": ("TABLE_2", "DATA_SCIENCE", 5),
    "T22-MLC-1": ("TABLE_2", "DATA_SCIENCE", 15),
    "T31-SYS-1": ("TABLE_3", "SOFTWARE_DEVELOPMENT", 5),
    "T31-EXR-1": ("TABLE_3", "SOFTWARE_DEVELOPMENT", 2),
    "T31-EXR-2": ("TABLE_3", "SOFTWARE_DEVELOPMENT", 3),
    "T31-CLD-1": ("TABLE_3", "SOFTWARE_DEVELOPMENT", 5),
    "T31-APP-1": ("TABLE_3", "SOFTWARE_DEVELOPMENT", 5),
    "T31-WEB-1": ("TABLE_3", "SOFTWARE_DEVELOPMENT", 10),
    "T31-SWE-1": ("TABLE_3", "SOFTWARE_DEVELOPMENT", 10),
    "T32-VIZ-1": ("TABLE_3", "DATA_SCIENCE", 5),
    "T32-AIML-1": ("TABLE_3", "DATA_SCIENCE", 10),
    "T32-DLP-1": ("TABLE_3", "DATA_SCIENCE", 5),
    "T32-DLP-2": ("TABLE_3", "DATA_SCIENCE", 5),
    "T32-DLP-3": ("TABLE_3", "DATA_SCIENCE", 5),
    "T32-AWS-1": ("TABLE_3", "DATA_SCIENCE", 10),
}


def activity_is_current(completed_date: str, today: date) -> bool:
    try:
        completed = date.fromisoformat(completed_date[:10])
    except ValueError:
        return False
    return completed >= today - timedelta(days=ACTIVITY_POINT_VALID_DAYS)


def level_stages(
    level: int, stages: dict[str, StudentTrainingStageRecord]
) -> list[StudentTrainingStageRecord]:
    """The stages staff record results for. The viva itself is not one of them."""
    return sorted(
        (row for row in stages.values() if row.level == level and row.evaluation_type != "ONE_ON_ONE"),
        key=lambda row: row.stage_num,
    )


def stage_passed(row: StudentTrainingStageRecord) -> bool:
    if row.evaluation_type == "AI_MOCK":
        return row.status_text == "Hire"
    return row.obtained_marks >= row.min_required


def level_total_reached(rows: list[StudentTrainingStageRecord]) -> bool:
    return all(
        sum(r.obtained_marks for r in rows) * 100 >= row.level_pass_pct * sum(r.max_marks for r in rows)
        for row in rows
    )


def level_passed(level: int, stages: dict[str, StudentTrainingStageRecord]) -> bool:
    """Every stage passed and the level total high enough. The stages come from the uploaded levels."""
    rows = level_stages(level, stages)
    return bool(rows) and all(stage_passed(row) for row in rows) and level_total_reached(rows)


def viva_blockers(
    student: Student,
    stage_rows: Iterable[StudentTrainingStageRecord],
    approved_points: Iterable[ActivityPointSubmissionRecord],
    *,
    has_viva: bool = False,
) -> list[str]:
    """What is still missing, in words the student can act on. Empty means eligible.

    The last Level 3 stage is the viva itself, so Level 3 here means the stages before it.
    has_viva: the points were valid when the viva was booked, so their expiry since then is ignored.
    """
    stages = {stage.stage_id: stage for stage in stage_rows}
    blockers: list[str] = []

    for level in (1, 2):
        if not level_passed(level, stages):
            blockers.append(f"Pass Level {level}.")

    # Level 3 is named stage by stage, because the viva is part of it.
    final = level_stages(3, stages)
    if not final:
        blockers.append("Pass the Level 3 stages before the viva.")
    blockers.extend(f"Level 3: pass {row.title}." for row in final if not stage_passed(row))
    if not level_total_reached(final):
        blockers.append(f"Level 3: reach {final[0].level_pass_pct}% in total.")

    today = datetime.now(INDIA).date()
    # Each activity counts once, however many times it was submitted.
    earned = {row.activity_id for row in approved_points if has_viva or activity_is_current(row.completed_date, today)}
    domain = student.target_domain.value if student.target_domain else None
    points = {"TABLE_1": 0, "TABLE_2": 0, "TABLE_3": 0}
    for activity_id in earned & ACTIVITIES.keys():
        table, activity_domain, value = ACTIVITIES[activity_id]
        if activity_domain in ("COMMON", domain):
            points[table] += value

    needed = {"TABLE_1": 10, "TABLE_2": 15}
    if student.applying_track is None or student.applying_track.value != "INTERNSHIP":
        needed["TABLE_3"] = 25
    if any(points[table] < minimum for table, minimum in needed.items()):
        blockers.append("Earn the activity points for your track.")
    return blockers


async def viva_booking_blockers(
    db: AsyncSession, student: Student, email: str, *, has_viva: bool = False
) -> list[str]:
    """viva_blockers for one student, read from the database."""
    stages = await db.execute(
        select(StudentTrainingStageRecord).where(
            func.upper(StudentTrainingStageRecord.student_roll) == student.roll_number.strip().upper()
        )
    )
    approved = await db.execute(
        select(ActivityPointSubmissionRecord).where(
            func.lower(ActivityPointSubmissionRecord.student_email) == email.strip().lower(),
            ActivityPointSubmissionRecord.review_status == "APPROVED",
        )
    )
    return viva_blockers(student, stages.scalars(), approved.scalars(), has_viva=has_viva)


async def list_viva_candidates(db: AsyncSession) -> list[dict]:
    """Every eligible student and where their viva stands, read fresh from the database."""
    students = (
        await db.execute(
            select(Student, User)
            .join(User, Student.user_id == User.id)
            .where(User.is_active.is_(True), User.approval_status == "APPROVED")
            .order_by(User.full_name, Student.roll_number)
        )
    ).all()

    stages_by_roll: dict[str, list] = defaultdict(list)
    for stage in (await db.execute(select(StudentTrainingStageRecord))).scalars():
        stages_by_roll[stage.student_roll.strip().upper()].append(stage)

    points_by_email: dict[str, list] = defaultdict(list)
    approved = select(ActivityPointSubmissionRecord).where(
        ActivityPointSubmissionRecord.review_status == "APPROVED"
    )
    for submission in (await db.execute(approved)).scalars():
        points_by_email[submission.student_email.strip().lower()].append(submission)

    slots_by_email: dict[str, list[OneOnOneSlotRecordModel]] = defaultdict(list)
    booked = (
        select(OneOnOneSlotRecordModel)
        .where(OneOnOneSlotRecordModel.student_email.is_not(None))
        .order_by(OneOnOneSlotRecordModel.date, OneOnOneSlotRecordModel.created_at)
    )
    for slot in (await db.execute(booked)).scalars():
        slots_by_email[slot.student_email.strip().lower()].append(slot)

    last_evaluation: dict[str, PortalExaminerEvaluationRecord] = {}
    evaluations = select(PortalExaminerEvaluationRecord).order_by(PortalExaminerEvaluationRecord.created_at)
    for evaluation in (await db.execute(evaluations)).scalars():
        last_evaluation[evaluation.student_roll.strip().upper()] = evaluation

    candidates = []
    for student, user in students:
        roll, email = student.roll_number.strip().upper(), user.email.strip().lower()
        slots = slots_by_email[email]
        evaluation = last_evaluation.get(roll)
        if viva_blockers(
            student, stages_by_roll[roll], points_by_email[email], has_viva=bool(slots or evaluation)
        ):
            continue

        # A booked viva comes before the result of an earlier one.
        slot: Optional[OneOnOneSlotRecordModel] = next(
            (s for s in slots if s.status.upper() in ACTIVE_SLOT_STATUSES), None
        )
        ready: Optional[bool] = None
        if slot is not None:
            status = "REQUESTED" if slot.status.upper() == "REQUESTED" else "SCHEDULED"
        elif evaluation is not None or slots:
            status = "COMPLETED"
            slot = next((s for s in slots if evaluation and s.id == evaluation.slot_id), None) or (
                slots[-1] if slots else None
            )
            ready = evaluation.is_placement_ready if evaluation else slot.is_placement_ready
        else:
            status = "NOT_BOOKED"

        candidates.append(
            {
                "userId": str(user.id),
                "studentName": user.full_name or roll,
                "studentEmail": email,
                "studentRoll": roll,
                "status": status,
                "date": slot.date if slot else None,
                "slotTime": slot.slot_time if slot else None,
                "instructor": slot.instructor if slot else None,
                "isPlacementReady": ready,
            }
        )
    return candidates
