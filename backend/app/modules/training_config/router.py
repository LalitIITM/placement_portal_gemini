from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.audit.service import record_audit_event
from app.modules.iam.models import RoleName
from app.modules.iam.security import CurrentPrincipal, get_current_principal, require_roles
from app.modules.training_config.seed import TEMPLATE
from app.modules.training_config.service import (
    parse_training_csv,
    publish_training_config,
    published_config,
    students_started,
)
from app.shared.database import get_db

router = APIRouter(prefix="/api/v1/training/config", tags=["Training Levels"])

StaffPrincipal = Depends(require_roles(RoleName.PLACEMENT_COORDINATOR, RoleName.ADMIN))
MAX_BYTES = 1024 * 1024


async def _read_csv(file: UploadFile) -> tuple[str, dict[str, Any]]:
    filename = (file.filename or "")[:255]
    if not filename.lower().endswith(".csv"):
        raise HTTPException(400, "Upload a CSV file.")
    content = await file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "The file cannot be larger than 1 MB.")
    return filename, parse_training_csv(content)


@router.get("/template")
async def download_template(principal: CurrentPrincipal = StaffPrincipal) -> FileResponse:
    return FileResponse(TEMPLATE, media_type="text/csv", filename=TEMPLATE.name)


@router.get("/current")
async def current_config(
    principal: CurrentPrincipal = Depends(get_current_principal), db: AsyncSession = Depends(get_db)
) -> dict[str, Any]:
    version_number, stages = await published_config(db)
    return {
        "versionNumber": version_number,
        "stages": [
            {
                "id": stage.stage_id,
                "level": stage.level,
                "stageNum": stage.stage_num,
                "title": stage.title,
                "description": stage.description,
                "evaluationType": stage.evaluation_type,
                "maxMarks": stage.max_marks,
                "minRequired": stage.min_required,
                "levelPassPct": stage.level_pass_pct,
            }
            for stage in stages
        ],
    }


@router.post("/preview")
async def preview_config(
    file: UploadFile = File(...),
    principal: CurrentPrincipal = StaffPrincipal,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    filename, parsed = await _read_csv(file)
    return {"filename": filename, **parsed, "studentsStarted": await students_started(db)}


@router.post("/publish")
async def publish_config(
    file: UploadFile = File(...),
    principal: CurrentPrincipal = StaffPrincipal,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    filename, parsed = await _read_csv(file)
    if not parsed["valid"]:
        first = parsed["errors"][0]["message"] if parsed["errors"] else "It has no stages."
        raise HTTPException(400, f"The file has errors, so nothing was published. {first}")

    version = await publish_training_config(
        db,
        filename=filename,
        checksum=parsed["checksum"],
        rows=parsed["rows"],
        published_by=principal.user.id,
    )
    await record_audit_event(
        db,
        action="TRAINING_CONFIG_PUBLISHED",
        entity_type="TrainingConfigVersion",
        entity_id=str(version.id),
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        after_state={
            "version_number": version.version_number,
            "source_filename": filename,
            "stage_count": len(parsed["rows"]),
            "checksum": parsed["checksum"],
        },
    )
    return {"versionNumber": version.version_number, "stageCount": len(parsed["rows"])}
