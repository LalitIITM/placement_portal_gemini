"""add uploaded training levels

Revision ID: b7d2f0a6c318
Revises: e13bed69bac7
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "b7d2f0a6c318"
down_revision: Union[str, Sequence[str], None] = "e13bed69bac7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False)
        for name in ("created_at", "updated_at")
    ]


def upgrade() -> None:
    op.create_table(
        "training_config_versions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("source_filename", sa.String(255), nullable=False),
        sa.Column("source_checksum", sa.String(64), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("published_by", sa.UUID(), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False),
        *_timestamps(),
        sa.CheckConstraint("status IN ('PUBLISHED', 'ARCHIVED')", name="ck_training_config_version_status"),
        sa.ForeignKeyConstraint(["published_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("version_number", name="uq_training_config_version_number"),
    )
    op.create_table(
        "training_config_stages",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("version_id", sa.UUID(), nullable=False),
        sa.Column("stage_id", sa.String(16), nullable=False),
        sa.Column("level", sa.Integer(), nullable=False),
        sa.Column("stage_num", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("evaluation_type", sa.String(24), nullable=False),
        sa.Column("max_marks", sa.Integer(), nullable=False),
        sa.Column("min_required", sa.Integer(), nullable=False),
        sa.Column("level_pass_pct", sa.Integer(), nullable=False),
        *_timestamps(),
        sa.CheckConstraint("level IN (1, 2, 3)", name="ck_training_config_stage_level"),
        sa.CheckConstraint(
            "evaluation_type IN ('MARKS', 'AI_MOCK', 'ONE_ON_ONE')", name="ck_training_config_stage_type"
        ),
        sa.CheckConstraint(
            "min_required >= 0 AND min_required <= max_marks", name="ck_training_config_stage_marks"
        ),
        sa.CheckConstraint(
            "level_pass_pct >= 0 AND level_pass_pct <= 100", name="ck_training_config_stage_pass_pct"
        ),
        sa.ForeignKeyConstraint(["version_id"], ["training_config_versions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("version_id", "stage_id", name="uq_training_config_stage_id"),
        sa.UniqueConstraint("version_id", "level", "stage_num", name="uq_training_config_stage_order"),
    )
    op.create_index("ix_training_config_stages_version_id", "training_config_stages", ["version_id"])

    op.add_column(
        "student_training_stage_records",
        sa.Column("level_pass_pct", sa.Integer(), server_default="0", nullable=False),
    )
    # The pass marks used until now: Level 1 needs 80% in total, Level 2 needs 60%.
    op.execute(
        "UPDATE student_training_stage_records "
        "SET level_pass_pct = CASE level WHEN 1 THEN 80 WHEN 2 THEN 60 ELSE 0 END"
    )


def downgrade() -> None:
    op.drop_column("student_training_stage_records", "level_pass_pct")
    op.drop_table("training_config_stages")
    op.drop_table("training_config_versions")
