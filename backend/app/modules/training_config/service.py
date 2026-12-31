"""Level 1, 2 and 3 training stages, uploaded as one CSV by the coordinator or admin.

A student keeps the version of a level they have started. Levels they have not started
follow the newest published version.
"""

import csv
import hashlib
import io
import re
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import delete, func, insert, select, text, tuple_, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.portal_state.models import StudentTrainingStageRecord
from app.modules.training_config.models import TrainingConfigStage, TrainingConfigVersion

HEADERS = [
    "stage_id",
    "level",
    "stage_num",
    "title",
    "description",
    "evaluation_type",
    "max_marks",
    "min_required",
    "level_pass_percent",
]
LEVELS = (1, 2, 3)
EVALUATION_TYPES = {"MARKS", "AI_MOCK", "ONE_ON_ONE"}
MAX_MARKS = 1000


def parse_training_csv(content: bytes) -> dict[str, Any]:
    """Checks the file and returns its stages. Writes nothing."""
    errors: list[dict[str, Any]] = []
    rows: list[dict[str, Any]] = []

    def result() -> dict[str, Any]:
        return {
            "valid": not errors and bool(rows),
            "checksum": hashlib.sha256(content).hexdigest(),
            "rows": rows,
            "errors": errors,
        }

    def error(row: int, message: str) -> None:
        errors.append({"row": row, "message": message})

    try:
        reader = csv.DictReader(io.StringIO(content.decode("utf-8-sig")), strict=True)
        headers = [(name or "").strip() for name in (reader.fieldnames or [])]
        if headers != HEADERS:
            error(1, "The first line must have these columns in this order: " + ", ".join(HEADERS))
            return result()
        reader.fieldnames = headers
        for number, raw in enumerate(reader, start=2):
            if None in raw or None in raw.values():
                error(number, f"Expected {len(HEADERS)} columns.")
                continue
            values = {key: value.strip() for key, value in raw.items()}
            if any(values.values()):
                row, problems = _parse_row(values)
                for problem in problems:
                    error(number, problem)
                rows.append({**row, "row": number})
    except UnicodeDecodeError:
        error(0, "Save the file as UTF-8 CSV.")
        return result()
    except csv.Error as exc:
        error(0, f"The file is not a readable CSV: {exc}")
        return result()

    # Rules across rows only make sense once every row can be read.
    if not errors:
        _check_levels(rows, error)
    for row in rows:
        del row["row"]
    rows.sort(key=lambda row: (row["level"] or 0, row["stage_num"] or 0))
    return result()


def _parse_row(values: dict[str, str]) -> tuple[dict[str, Any], list[str]]:
    problems: list[str] = []

    def whole(column: str, low: int, high: int) -> Optional[int]:
        if re.fullmatch(r"[0-9]{1,6}", values[column]) and low <= int(values[column]) <= high:
            return int(values[column])
        problems.append(f"{column} must be a whole number from {low} to {high}.")
        return None

    row: dict[str, Any] = {
        "stage_id": values["stage_id"].upper(),
        "level": whole("level", 1, 3),
        "stage_num": whole("stage_num", 1, 99),
        "title": values["title"],
        "description": values["description"],
        "evaluation_type": values["evaluation_type"].upper(),
        "max_marks": whole("max_marks", 0, MAX_MARKS),
        "min_required": whole("min_required", 0, MAX_MARKS),
        "level_pass_pct": whole("level_pass_percent", 0, 100),
    }
    if not re.fullmatch(r"[A-Z0-9_-]{1,16}", row["stage_id"]):
        problems.append("stage_id must be 1 to 16 letters, digits, - or _.")
    # Keeps an id in one level, so it cannot clash with a level a student has already started.
    elif row["level"] and not row["stage_id"].startswith(f"L{row['level']}-"):
        problems.append(f"stage_id must start with L{row['level']}- for a Level {row['level']} stage.")
    if not 1 <= len(row["title"]) <= 160:
        problems.append("title must be 1 to 160 characters.")
    if not 1 <= len(row["description"]) <= 2000:
        problems.append("description must be 1 to 2000 characters.")
    if row["evaluation_type"] not in EVALUATION_TYPES:
        problems.append("evaluation_type must be MARKS, AI_MOCK or ONE_ON_ONE.")
    elif row["max_marks"] is not None and row["min_required"] is not None:
        if row["evaluation_type"] != "MARKS":
            if row["max_marks"] or row["min_required"]:
                problems.append(f"{row['evaluation_type']} has no marks, so max_marks and min_required must be 0.")
        elif row["max_marks"] == 0:
            problems.append("max_marks must be more than 0.")
        elif row["min_required"] > row["max_marks"]:
            problems.append("min_required cannot be more than max_marks.")
    return row, problems


def _check_levels(rows: list[dict[str, Any]], error) -> None:
    ids: set[str] = set()
    positions: set[tuple[int, int]] = set()
    for row in rows:
        if row["stage_id"] in ids:
            error(row["row"], f"stage_id {row['stage_id']} is used twice.")
        if (row["level"], row["stage_num"]) in positions:
            error(row["row"], f"Level {row['level']} already has a stage {row['stage_num']}.")
        ids.add(row["stage_id"])
        positions.add((row["level"], row["stage_num"]))

    for level in LEVELS:
        stages = [row for row in rows if row["level"] == level]
        if not any(row["evaluation_type"] != "ONE_ON_ONE" for row in stages):
            error(0, f"Level {level} needs at least one MARKS or AI_MOCK stage.")
            continue
        if len({row["level_pass_pct"] for row in stages}) > 1:
            error(stages[0]["row"], f"level_pass_percent must be the same on every Level {level} row.")
        elif stages[0]["level_pass_pct"] and not any(row["max_marks"] for row in stages):
            error(stages[0]["row"], f"Level {level} has no marks, so level_pass_percent must be 0.")

    vivas = [row for row in rows if row["evaluation_type"] == "ONE_ON_ONE"]
    last = max((row["stage_num"] for row in rows if row["level"] == 3), default=0)
    if len(vivas) != 1 or (vivas[0]["level"], vivas[0]["stage_num"]) != (3, last):
        error(vivas[0]["row"] if vivas else 0, "Exactly one ONE_ON_ONE stage is needed, as the last stage of Level 3.")


async def lock_training_config(db: AsyncSession, *, publishing: bool = False) -> None:
    """Until the transaction ends: a publish waits for marks being saved, and the other way round."""
    function = "pg_advisory_xact_lock" if publishing else "pg_advisory_xact_lock_shared"
    await db.execute(text(f"SELECT {function}(hashtext('training-config'))"))


async def published_config(db: AsyncSession) -> tuple[Optional[int], list[TrainingConfigStage]]:
    version = await db.scalar(
        select(TrainingConfigVersion)
        .where(TrainingConfigVersion.status == "PUBLISHED")
        .order_by(TrainingConfigVersion.version_number.desc())
        .limit(1)
    )
    if version is None:
        return None, []
    stages = await db.scalars(
        select(TrainingConfigStage)
        .where(TrainingConfigStage.version_id == version.id)
        .order_by(TrainingConfigStage.level, TrainingConfigStage.stage_num)
    )
    return version.version_number, list(stages)


def new_student_stage(roll: str, stage: TrainingConfigStage) -> dict[str, Any]:
    """A stage as stored for a student who has no result in it yet."""
    return {
        "student_roll": roll,
        "stage_id": stage.stage_id,
        "level": stage.level,
        "stage_num": stage.stage_num,
        "title": stage.title,
        "description": stage.description,
        "evaluation_type": stage.evaluation_type,
        "max_marks": stage.max_marks,
        "min_required": stage.min_required,
        "level_pass_pct": stage.level_pass_pct,
        "obtained_marks": 0,
        "attempts_used": 0,
        "max_attempts": 2,
        "status_text": "PENDING",
    }


async def publish_training_config(
    db: AsyncSession, *, filename: str, checksum: str, rows: list[dict[str, Any]], published_by: Optional[UUID]
) -> TrainingConfigVersion:
    """Stores the new version and moves every level a student has not started to it."""
    await lock_training_config(db, publishing=True)
    latest = await db.scalar(select(func.max(TrainingConfigVersion.version_number)))
    await db.execute(
        update(TrainingConfigVersion)
        .where(TrainingConfigVersion.status == "PUBLISHED")
        .values(status="ARCHIVED")
    )
    version = TrainingConfigVersion(
        version_number=(latest or 0) + 1,
        source_filename=filename,
        source_checksum=checksum,
        status="PUBLISHED",
        published_by=published_by,
        published_at=datetime.now(timezone.utc),
    )
    db.add(version)
    await db.flush()
    stages = [TrainingConfigStage(version_id=version.id, **row) for row in rows]
    db.add_all(stages)
    await db.flush()

    record = StudentTrainingStageRecord
    rolls = list(await db.scalars(select(record.student_roll).distinct()))
    started_levels = select(record.student_roll, record.level).where(record.attempts_used > 0).distinct()
    started = {tuple(pair) for pair in await db.execute(started_levels)}
    await db.execute(
        delete(record)
        .where(tuple_(record.student_roll, record.level).not_in(started_levels))
        .execution_options(synchronize_session=False)
    )
    fresh = [
        new_student_stage(roll, stage)
        for roll in rolls
        for stage in stages
        if (roll, stage.level) not in started
    ]
    if fresh:
        await db.execute(insert(record), fresh)
    return version


async def students_started(db: AsyncSession) -> dict[str, int]:
    """How many students have started each level. They keep their current version of it."""
    record = StudentTrainingStageRecord
    counts = await db.execute(
        select(record.level, func.count(record.student_roll.distinct()))
        .where(record.attempts_used > 0)
        .group_by(record.level)
    )
    found = {level: count for level, count in counts}
    return {str(level): found.get(level, 0) for level in LEVELS}
