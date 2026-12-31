from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.training_config.service import parse_training_csv, publish_training_config, published_config

TEMPLATE = Path(__file__).resolve().parents[3] / "templates" / "training_levels_template.csv"


async def ensure_training_config_seed(session: AsyncSession) -> None:
    """Publishes the standard levels when nothing is published yet. An uploaded version is left alone."""
    version_number, _ = await published_config(session)
    if version_number is not None:
        return
    parsed = parse_training_csv(TEMPLATE.read_bytes())
    if not parsed["valid"]:
        raise ValueError(f"{TEMPLATE.name} is not valid: {parsed['errors']}")
    await publish_training_config(
        session, filename=TEMPLATE.name, checksum=parsed["checksum"], rows=parsed["rows"], published_by=None
    )
