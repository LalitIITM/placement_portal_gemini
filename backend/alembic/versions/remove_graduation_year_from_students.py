"""remove graduation_year from students

Revision ID: c8f2a91d6e40
Revises: b7c4d91e2a63
"""

from alembic import op
import sqlalchemy as sa

revision = "c8f2a91d6e40"
down_revision = "b7c4d91e2a63"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_column("students", "graduation_year")


def downgrade() -> None:
    # Historical graduation-year values cannot be reconstructed.
    op.add_column(
        "students",
        sa.Column("graduation_year", sa.Integer(), nullable=True),
    )
