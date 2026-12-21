"""allow unassigned one-on-one slots

Revision ID: d6a9e65ae21d
Revises: 7e4fbae83c07
Create Date: 2026-12-18 09:07:25.210545

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d6a9e65ae21d"
down_revision: Union[str, Sequence[str], None] = "7e4fbae83c07"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "one_on_one_slot_records",
        "student_email",
        existing_type=sa.String(length=255),
        nullable=True,
    )
    op.alter_column(
        "one_on_one_slot_records",
        "student_name",
        existing_type=sa.String(length=160),
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "one_on_one_slot_records",
        "student_name",
        existing_type=sa.String(length=160),
        nullable=False,
    )
    op.alter_column(
        "one_on_one_slot_records",
        "student_email",
        existing_type=sa.String(length=255),
        nullable=False,
    )
