"""add instructor email to one-on-one slots

Revision ID: a91c7e42d605
Revises: de47e35433cc
"""

import sqlalchemy as sa

from alembic import op

revision = "a91c7e42d605"
down_revision = "de47e35433cc"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "one_on_one_slot_records",
        sa.Column("instructor_email", sa.String(length=255), nullable=True),
    )
    op.create_index(
        "ix_one_on_one_slot_records_instructor_email",
        "one_on_one_slot_records",
        ["instructor_email"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_one_on_one_slot_records_instructor_email",
        table_name="one_on_one_slot_records",
    )
    op.drop_column("one_on_one_slot_records", "instructor_email")
