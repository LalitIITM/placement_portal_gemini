"""Training marks and activity proof: the rules for changing them, each change written to the audit log.

BRULE-05 levels in order, BRULE-09 two attempts, BRULE-10 second attempt only after a fail,
BRULE-12 changes need a reason, BRULE-17 one proof per activity.
"""

import re
import uuid
from collections import defaultdict
from collections.abc import Iterable
from datetime import date, datetime
from typing import Any, Literal, Optional
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.audit.service import record_audit_event
from app.modules.iam.models import RoleName
from app.modules.iam.security import CurrentPrincipal, require_roles
from app.modules.portal_state.models import ActivityPointSubmissionRecord, StudentTrainingStageRecord
from app.modules.portal_state.viva_rules import ACTIVITIES, INDIA, activity_is_current, level_passed, level_stages
from app.modules.student.models import Student
from app.shared.database import get_db

router = APIRouter(prefix="/api/v1/portal-state", tags=["Training Records"])

StaffPrincipal = Depends(require_roles(RoleName.PLACEMENT_COORDINATOR, RoleName.ADMIN))

DRIVE_HOSTS = {"drive.google.com", "docs.google.com"}
OPEN_REVIEWS = ("PENDING_COORDINATOR", "APPROVED")


# ---------------------------------------------------------------- marks


class StageResultIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    stage_id: str = Field(..., alias="stageId", max_length=16)
    attempt: Literal[1, 2]
    marks: Optional[int] = Field(None, ge=0)
    outcome: Optional[Literal["Hire", "No-Hire"]] = None


class StageResultsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_roll: str = Field(..., alias="studentRoll", min_length=1, max_length=32)
    results: list[StageResultIn] = Field(..., min_length=1, max_length=20)
    reason: Optional[str] = Field(None, max_length=500)


def stage_dict(row: StudentTrainingStageRecord) -> dict[str, Any]:
    return {
        "id": row.stage_id,
        "level": row.level,
        "stageNum": row.stage_num,
        "title": row.title,
        "description": row.description,
        "evaluationType": row.evaluation_type,
        "maxMarks": row.max_marks,
        "minRequired": row.min_required,
        "levelPassPct": row.level_pass_pct,
        "obtainedMarks": row.obtained_marks,
        "attemptsUsed": row.attempts_used,
        "maxAttempts": row.max_attempts,
        "statusText": row.status_text,
    }


async def stages_by_roll(db: AsyncSession, roll: Optional[str] = None) -> dict[str, list[dict[str, Any]]]:
    stmt = select(StudentTrainingStageRecord).order_by(
        StudentTrainingStageRecord.level, StudentTrainingStageRecord.stage_num
    )
    if roll is not None:
        stmt = stmt.where(StudentTrainingStageRecord.student_roll == roll)
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in (await db.execute(stmt)).scalars():
        grouped[row.student_roll.strip().upper()].append(stage_dict(row))
    return dict(grouped)


def _result(row: StudentTrainingStageRecord) -> dict[str, Any]:
    return {"marks": row.obtained_marks, "attempt": row.attempts_used, "status": row.status_text}


async def apply_stage_results(
    db: AsyncSession,
    principal: CurrentPrincipal,
    roll: str,
    rows: Iterable[StudentTrainingStageRecord],
    results: Iterable[StageResultIn],
    reason: Optional[str],
) -> None:
    """Checks and stores results for one student. Nothing is stored if any of them is refused."""
    stages = {row.stage_id: row for row in rows}
    reason = (reason or "").strip()

    def order(item: StageResultIn) -> tuple[int, int]:
        row = stages.get(item.stage_id)
        return (row.level, row.stage_num) if row else (0, 0)

    for item in sorted(results, key=order):
        row = stages.get(item.stage_id)
        if row is None or row.evaluation_type == "ONE_ON_ONE":
            raise HTTPException(404, f"{item.stage_id} is not a stage that takes marks.")

        if row.evaluation_type == "MARKS":
            if item.marks is None or item.marks > row.max_marks:
                raise HTTPException(422, f"{row.title}: enter marks from 0 to {row.max_marks}.")
            marks, state = item.marks, "PASSED" if item.marks >= row.min_required else "BELOW_CUTOFF"
        else:
            if item.outcome is None:
                raise HTTPException(422, f"{row.title}: enter Hire or No-Hire.")
            marks, state = row.obtained_marks, item.outcome

        before = _result(row)
        after = {"marks": marks, "attempt": item.attempt, "status": state}
        if before == after:
            continue

        corrected = row.attempts_used == item.attempt
        if item.attempt < row.attempts_used:
            raise HTTPException(
                409, f"BRULE-09: {row.title} already has a second attempt, the most a student can have."
            )
        if corrected and not reason:
            raise HTTPException(409, f"BRULE-12: {row.title} already has this result. Give a reason to change it.")
        if row.attempts_used == 0:
            for lower in range(1, row.level):
                if not level_passed(lower, stages):
                    raise HTTPException(409, f"BRULE-05: the student has to pass Level {lower} first.")
        if row.attempts_used == 1 and item.attempt == 2:
            failed = row.status_text not in {"PASSED", "Hire"}
            level_done = all(s.attempts_used > 0 for s in level_stages(row.level, stages))
            # Every stage can be passed while the level total is still short; that also allows a retry.
            if not failed and not (row.level_pass_pct > 0 and level_done and not level_passed(row.level, stages)):
                raise HTTPException(
                    409, f"BRULE-10: {row.title} is passed, so there is no second attempt."
                )

        row.obtained_marks, row.attempts_used, row.status_text = marks, item.attempt, state
        await record_audit_event(
            db,
            action="TRAINING_MARKS_CORRECTED" if corrected else "TRAINING_MARKS_RECORDED",
            entity_type="StudentTrainingStageRecord",
            entity_id=f"{roll}:{row.stage_id}",
            actor_id=principal.user.id,
            actor_role=principal.active_role.value,
            before_state=before,
            after_state={**after, "reason": reason} if reason else after,
        )
    await db.flush()


@router.post("/training-results")
async def save_training_results(
    payload: StageResultsIn,
    principal: CurrentPrincipal = StaffPrincipal,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    # Imported here because router.py imports this module.
    from app.modules.portal_state.router import _ensure_roll_stages

    roll = payload.student_roll.strip().upper()
    # The lock makes two coordinators saving the same student take turns.
    student = (
        await db.execute(select(Student.id).where(func.upper(Student.roll_number) == roll).with_for_update())
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(404, f"No student with roll number {roll}.")
    rows = await _ensure_roll_stages(db, roll)
    await apply_stage_results(db, principal, roll, rows, payload.results, payload.reason)
    return {"studentRoll": roll, "trainingStages": [stage_dict(row) for row in rows]}


# ---------------------------------------------------------------- activity proof


class ActivityProofIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    activity_id: str = Field(..., alias="activityId", max_length=32)
    proof_url: str = Field(..., alias="proofUrl", max_length=2000)
    completed_date: date = Field(..., alias="completedDate")
    label: str = Field("", max_length=255)


class ActivityReviewIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["APPROVED", "REJECTED"]
    note: Optional[str] = Field(None, max_length=500)


def proof_key(url: Optional[str]) -> str:
    """The Drive file id if there is one, so that two links to one file count as the same proof."""
    link = (url or "").strip()
    match = re.search(r"/d/([\w-]+)|[?&]id=([\w-]+)", link)
    return next((part for part in match.groups() if part), link) if match else link


def submission_dict(row: ActivityPointSubmissionRecord) -> dict[str, Any]:
    return {
        "id": row.id,
        "studentName": row.student_name,
        "studentEmail": row.student_email,
        "activityId": row.activity_id,
        "evidenceFileName": row.evidence_file_name,
        "evidenceFileType": row.evidence_file_type,
        "evidenceFileSize": row.evidence_file_size,
        "proofUrl": row.proof_url,
        "completedDate": row.completed_date,
        "reviewStatus": row.review_status,
        "reviewerNote": row.reviewer_note,
    }


async def check_new_proof(
    db: AsyncSession, *, email: str, activity_id: str, proof_url: Optional[str], completed: str
) -> None:
    """Refuses a proof that is dated in the future, already counted, or used for another activity."""
    today = datetime.now(INDIA).date()
    if completed[:10] > today.isoformat():
        raise HTTPException(422, "The completion date cannot be in the future.")

    # Held until the save finishes, so two submissions at once cannot both pass the check.
    await db.execute(text("SELECT pg_advisory_xact_lock(hashtext('activity-proof'))"))
    key = proof_key(proof_url)
    counted = select(ActivityPointSubmissionRecord).where(
        ActivityPointSubmissionRecord.review_status.in_(OPEN_REVIEWS)
    )
    for row in (await db.execute(counted)).scalars():
        mine = row.student_email.strip().lower() == email.strip().lower()
        if mine and row.activity_id == activity_id:
            if row.review_status == "PENDING_COORDINATOR":
                raise HTTPException(409, "Your proof for this activity is already waiting for review.")
            if activity_is_current(row.completed_date, today):
                raise HTTPException(409, "This activity is already approved.")
        if key and proof_key(row.proof_url) == key:
            raise HTTPException(409, "BRULE-17: This proof was already used for an activity. Share a different file.")


@router.post("/activity-submissions", status_code=201)
async def submit_activity_proof(
    payload: ActivityProofIn,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.STUDENT)),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    student = (
        await db.execute(select(Student).where(Student.user_id == principal.user.id))
    ).scalar_one_or_none()
    if student is None:
        raise HTTPException(404, "Student profile has not been submitted.")

    activity = ACTIVITIES.get(payload.activity_id)
    domain = student.target_domain.value if student.target_domain else None
    if activity is None or activity[1] not in ("COMMON", domain):
        raise HTTPException(422, "This activity is not part of your track.")

    url = payload.proof_url.strip()
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname not in DRIVE_HOSTS:
        raise HTTPException(422, "BRULE-54: Share the proof as a Google Drive link.")

    completed = payload.completed_date.isoformat()
    await check_new_proof(
        db, email=principal.user.email, activity_id=payload.activity_id, proof_url=url, completed=completed
    )
    row = ActivityPointSubmissionRecord(
        id=f"ACT-{uuid.uuid4().hex[:20]}",
        student_name=principal.user.full_name,
        student_email=principal.user.email,
        activity_id=payload.activity_id,
        evidence_file_name=payload.label.strip() or "Google Drive file",
        evidence_file_type="GDRIVE",
        evidence_file_size="Google Drive",
        proof_url=url,
        completed_date=completed,
        review_status="PENDING_COORDINATOR",
    )
    db.add(row)
    await db.flush()
    await record_audit_event(
        db,
        action="ACTIVITY_PROOF_SUBMITTED",
        entity_type="ActivityPointSubmissionRecord",
        entity_id=row.id,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        after_state={"activity_id": row.activity_id, "completed_date": completed},
    )
    return submission_dict(row)


@router.post("/activity-submissions/{submission_id}/review")
async def review_activity_proof(
    submission_id: str,
    payload: ActivityReviewIn,
    principal: CurrentPrincipal = StaffPrincipal,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    row = (
        await db.execute(
            select(ActivityPointSubmissionRecord)
            .where(ActivityPointSubmissionRecord.id == submission_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(404, "This proof was not found.")
    if row.review_status != "PENDING_COORDINATOR":
        raise HTTPException(409, f"This proof was already {row.review_status.lower()}.")

    row.review_status = payload.decision
    row.reviewer_note = (payload.note or "").strip() or None
    await record_audit_event(
        db,
        action=f"ACTIVITY_PROOF_{payload.decision}",
        entity_type="ActivityPointSubmissionRecord",
        entity_id=row.id,
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        before_state={"review_status": "PENDING_COORDINATOR"},
        after_state={
            "review_status": row.review_status,
            "student_email": row.student_email,
            "activity_id": row.activity_id,
            "note": row.reviewer_note,
        },
    )
    return submission_dict(row)
