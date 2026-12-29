from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.activities.models import (
    ActivityCatalogueItem,
    ActivityCatalogueVersion,
)
from app.modules.activities.service import parse_activity_csv


CATALOGUE_TEMPLATE = (
    Path(__file__).resolve().parents[3]
    / "templates"
    / "activity_catalogue_template.csv"
)


async def ensure_activity_catalogue_seed(session: AsyncSession) -> None:
    """Create the baseline published activity catalogue when one does not exist.

    The authoritative CSV is validated using the same parser as the catalogue API.
    Existing published catalogues are left untouched.
    """
    published_version = await session.execute(
        select(ActivityCatalogueVersion.id)
        .where(ActivityCatalogueVersion.status == "PUBLISHED")
        .limit(1)
    )
    if published_version.scalar_one_or_none() is not None:
        return

    if not CATALOGUE_TEMPLATE.is_file():
        raise FileNotFoundError(
            f"Activity catalogue template not found: {CATALOGUE_TEMPLATE}"
        )

    content = CATALOGUE_TEMPLATE.read_bytes()
    parsed = parse_activity_csv(content)

    if not parsed["valid"]:
        details = "; ".join(
            f"row {error['row']}: {error['message']}"
            for error in parsed["errors"]
        )
        raise ValueError(f"Invalid activity catalogue seed CSV: {details}")

    latest_version = await session.execute(
        select(func.max(ActivityCatalogueVersion.version_number))
    )
    version_number = (latest_version.scalar_one() or 0) + 1

    version = ActivityCatalogueVersion(
        version_number=version_number,
        source_filename=CATALOGUE_TEMPLATE.name,
        source_checksum=parsed["checksum"],
        status="PUBLISHED",
        created_by=None,
        published_by=None,
        published_at=datetime.now(timezone.utc),
    )
    session.add(version)
    await session.flush()

    for row in parsed["rows"]:
        session.add(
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

    await session.flush()
