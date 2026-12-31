import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.shared.database import Base, TimestampMixin, generate_uuid


class TrainingConfigVersion(Base, TimestampMixin):
    """One uploaded set of Level 1, 2 and 3 stages. The newest PUBLISHED one is in use."""

    __tablename__ = "training_config_versions"
    __table_args__ = (
        UniqueConstraint("version_number", name="uq_training_config_version_number"),
        CheckConstraint("status IN ('PUBLISHED', 'ARCHIVED')", name="ck_training_config_version_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=generate_uuid)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    source_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    source_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    published_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class TrainingConfigStage(Base, TimestampMixin):
    __tablename__ = "training_config_stages"
    __table_args__ = (
        UniqueConstraint("version_id", "stage_id", name="uq_training_config_stage_id"),
        UniqueConstraint("version_id", "level", "stage_num", name="uq_training_config_stage_order"),
        CheckConstraint("level IN (1, 2, 3)", name="ck_training_config_stage_level"),
        CheckConstraint(
            "evaluation_type IN ('MARKS', 'AI_MOCK', 'ONE_ON_ONE')", name="ck_training_config_stage_type"
        ),
        CheckConstraint(
            "min_required >= 0 AND min_required <= max_marks", name="ck_training_config_stage_marks"
        ),
        CheckConstraint(
            "level_pass_pct >= 0 AND level_pass_pct <= 100", name="ck_training_config_stage_pass_pct"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=generate_uuid)
    version_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("training_config_versions.id", ondelete="CASCADE"), index=True, nullable=False
    )
    stage_id: Mapped[str] = mapped_column(String(16), nullable=False)
    level: Mapped[int] = mapped_column(Integer, nullable=False)
    stage_num: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    evaluation_type: Mapped[str] = mapped_column(String(24), nullable=False)
    max_marks: Mapped[int] = mapped_column(Integer, nullable=False)
    min_required: Mapped[int] = mapped_column(Integer, nullable=False)
    level_pass_pct: Mapped[int] = mapped_column(Integer, nullable=False)
