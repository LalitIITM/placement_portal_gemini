"""add student placement fields

Revision ID: 7e4fbae83c07
Revises: 5b4fb330d7c7
"""

from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "7e4fbae83c07"
down_revision: Union[str, Sequence[str], None] = "5b4fb330d7c7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()

    # Create PostgreSQL enum types.
    applying_track_enum = postgresql.ENUM(
        "INTERNSHIP",
        "FULL_TIME",
        name="student_applying_track_enum",
        create_type=False,
    )

    target_domain_enum = postgresql.ENUM(
        "DATA_SCIENCE",
        "SOFTWARE_DEVELOPMENT",
        name="student_target_domain_enum",
        create_type=False,
    )

    applying_track_enum.create(bind, checkfirst=True)
    target_domain_enum.create(bind, checkfirst=True)

    # Add placement registration fields.
    # Nullable initially: existing records must not receive fabricated values.
    op.add_column(
        "students",
        sa.Column("applying_track", applying_track_enum, nullable=True),
    )

    op.add_column(
        "students",
        sa.Column("target_domain", target_domain_enum, nullable=True),
    )

    # Add placement governance fields with database-level defaults.
    op.add_column(
        "students",
        sa.Column(
            "is_suspended",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )

    op.add_column(
        "students",
        sa.Column(
            "no_show_count",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )

    op.create_check_constraint(
        "ck_student_non_negative_no_show_count",
        "students",
        "no_show_count >= 0",
    )


def downgrade() -> None:
    bind = op.get_bind()

    op.drop_constraint(
        "ck_student_non_negative_no_show_count",
        "students",
        type_="check",
    )

    op.drop_column("students", "no_show_count")
    op.drop_column("students", "is_suspended")
    op.drop_column("students", "target_domain")
    op.drop_column("students", "applying_track")

    # Remove enum types after their dependent columns are removed.
    postgresql.ENUM(
        "DATA_SCIENCE",
        "SOFTWARE_DEVELOPMENT",
        name="student_target_domain_enum",
        create_type=False,
    ).drop(bind, checkfirst=True)

    postgresql.ENUM(
        "INTERNSHIP",
        "FULL_TIME",
        name="student_applying_track_enum",
        create_type=False,
    ).drop(bind, checkfirst=True)
