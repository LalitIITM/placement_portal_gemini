from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.activities.models import (
    ActivityCatalogueItem,
    ActivityCatalogueVersion,
)
from app.modules.activities.service import parse_activity_csv
from app.modules.audit.service import record_audit_event
from app.modules.iam.models import RoleName
from app.modules.iam.security import (
    CurrentPrincipal,
    get_current_principal,
    require_roles,
)
from app.shared.database import get_db

router = APIRouter(
    prefix="/api/v1/activities/catalogue",
    tags=["Activity Catalogue"],
)

MANAGE_CATALOGUE = require_roles(
    RoleName.ADMIN,
    RoleName.PLACEMENT_COORDINATOR,
)


class ActivityCataloguePublishRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    checksum: str = Field(pattern=r"^[a-f0-9]{64}$")
    rows: list[dict[str, Any]] = Field(min_length=1)


@router.get("/template")
async def download_activity_catalogue_template(
    principal: CurrentPrincipal = Depends(MANAGE_CATALOGUE),
):
    template_path = Path(__file__).resolve().parents[3] / "templates" / "activity_catalogue_template.csv"

    return FileResponse(
        path=template_path,
        media_type="text/csv",
        filename="activity_catalogue_template.csv",
    )


@router.post("/preview")
async def preview_activity_catalogue(
    file: UploadFile = File(...),
    principal: CurrentPrincipal = Depends(MANAGE_CATALOGUE),
):
    filename = file.filename or ""

    if not filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a CSV file.",
        )

    content = await file.read(2 * 1024 * 1024 + 1)

    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="CSV file cannot exceed 2 MB.",
        )

    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded CSV file is empty.",
        )

    result = parse_activity_csv(content)

    return {
        "filename": filename,
        **result,
    }


@router.post("/publish")
async def publish_activity_catalogue(
    file: UploadFile = File(...),
    principal: CurrentPrincipal = Depends(MANAGE_CATALOGUE),
    db: AsyncSession = Depends(get_db),
):
    filename = file.filename or ""

    if not filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a CSV file.",
        )

    content = await file.read(2 * 1024 * 1024 + 1)

    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="CSV file cannot exceed 2 MB.",
        )

    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded CSV file is empty.",
        )

    parsed = parse_activity_csv(content)

    if not parsed["valid"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "message": "CSV validation failed. Catalogue was not published.",
                "errors": parsed["errors"],
            },
        )

    rows = parsed["rows"]

    latest_version = await db.scalar(select(func.max(ActivityCatalogueVersion.version_number)))
    next_version = (latest_version or 0) + 1

    previous_published = await db.execute(
        select(ActivityCatalogueVersion).where(ActivityCatalogueVersion.status == "PUBLISHED")
    )

    for old_version in previous_published.scalars().all():
        old_version.status = "ARCHIVED"

    version = ActivityCatalogueVersion(
        version_number=next_version,
        source_filename=filename,
        source_checksum=parsed["checksum"],
        status="PUBLISHED",
        created_by=principal.user.id,
        published_by=principal.user.id,
        published_at=datetime.now(timezone.utc),
    )

    db.add(version)
    await db.flush()

    for row in rows:
        db.add(
            ActivityCatalogueItem(
                catalogue_version_id=version.id,
                activity_id=row["activity_id"],
                activity_type=row["activity_type"],
                domain=row["domain"],
                topic=row["topic"],
                title=row["title"],
                description=row["description"],
                points=row["points"],
                platform_url=row["platform_url"],
                is_active=row["is_active"],
            )
        )

    await record_audit_event(
        db,
        action="PUBLISH",
        entity_type="ACTIVITY_CATALOGUE",
        entity_id=str(version.id),
        actor_id=principal.user.id,
        actor_role=principal.active_role.value,
        after_state={
            "version_number": next_version,
            "source_filename": filename,
            "activity_count": len(rows),
            "checksum": parsed["checksum"],
        },
    )

    return {
        "message": "Activity catalogue published successfully.",
        "version_id": str(version.id),
        "version_number": next_version,
        "activity_count": len(rows),
    }


@router.get("/current")
async def get_current_activity_catalogue(
    principal: CurrentPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
):
    version = await db.scalar(
        select(ActivityCatalogueVersion)
        .where(ActivityCatalogueVersion.status == "PUBLISHED")
        .order_by(ActivityCatalogueVersion.version_number.desc())
        .limit(1)
    )

    if version is None:
        return {
            "version_number": None,
            "activities": [],
        }

    result = await db.execute(
        select(ActivityCatalogueItem)
        .where(
            ActivityCatalogueItem.catalogue_version_id == version.id,
            ActivityCatalogueItem.is_active.is_(True),
        )
        .order_by(
            ActivityCatalogueItem.domain,
            ActivityCatalogueItem.activity_type,
            ActivityCatalogueItem.activity_id,
        )
    )

    activities = result.scalars().all()

    return {
        "version_number": version.version_number,
        "activities": [
            {
                "activity_id": item.activity_id,
                "domain": item.domain,
                "type": item.activity_type,
                "topic": item.topic,
                "title": item.title,
                "description": item.description,
                "points": item.points,
                "platform_url": item.platform_url,
                "is_active": item.is_active,
            }
            for item in activities
        ],
    }
