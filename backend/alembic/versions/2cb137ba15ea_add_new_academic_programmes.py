"""add new academic programmes

Revision ID: 2cb137ba15ea
Revises: c8f2a91d6e40
"""

from typing import Sequence, Union

from alembic import op

revision: str = "2cb137ba15ea"
down_revision: Union[str, Sequence[str], None] = "c8f2a91d6e40"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "ALTER TYPE program_type_enum "
        "ADD VALUE IF NOT EXISTS 'BS_AEROSPACE'"
    )
    op.execute(
        "ALTER TYPE program_type_enum "
        "ADD VALUE IF NOT EXISTS 'BS_DATA_SCIENCE_MANAGEMENT'"
    )


def downgrade() -> None:
    # PostgreSQL does not directly support removing enum values.
    pass
