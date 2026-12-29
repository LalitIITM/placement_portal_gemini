import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.shared.database import Base, TimestampMixin, generate_uuid


class ActivityCatalogueVersion(Base, TimestampMixin):
    __tablename__ = "activity_catalogue_versions"
    __table_args__ = (
        UniqueConstraint("version_number", name="uq_activity_catalogue_version_number"),
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')",
            name="ck_activity_catalogue_version_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=generate_uuid)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    source_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    source_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="DRAFT", server_default="DRAFT", nullable=False)
    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    published_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class ActivityCatalogueItem(Base, TimestampMixin):
    __tablename__ = "activity_catalogue_items"
    __table_args__ = (
        UniqueConstraint(
            "catalogue_version_id",
            "activity_id",
            name="uq_activity_catalogue_version_activity",
        ),
        CheckConstraint(
            "type IN ('INTERNSHIP', 'FULL_TIME')",
            name="ck_activity_catalogue_type",
        ),
        CheckConstraint(
            "domain IN ('COMMON', 'DATA_SCIENCE', 'SOFTWARE_DEVELOPMENT')",
            name="ck_activity_catalogue_domain",
        ),
        CheckConstraint(
            "points >= 0",
            name="ck_activity_catalogue_points",
        ),
        CheckConstraint(
            "(domain = 'COMMON' AND type = 'INTERNSHIP') OR "
            "(domain IN ('DATA_SCIENCE', 'SOFTWARE_DEVELOPMENT') "
            "AND type IN ('INTERNSHIP', 'FULL_TIME'))",
            name="ck_activity_catalogue_domain_type",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=generate_uuid)
    catalogue_version_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("activity_catalogue_versions.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    activity_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    activity_type: Mapped[str] = mapped_column("type", String(16), nullable=False)
    domain: Mapped[str] = mapped_column(String(32), nullable=False)
    topic: Mapped[str] = mapped_column(String(160), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    platform_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true", nullable=False)
