"""update activity catalogue domain and type

Revision ID: 97002b6c16c9
Revises: f4e71680f5d0
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "97002b6c16c9"
down_revision: Union[str, Sequence[str], None] = "f4e71680f5d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Remove old constraints before changing the column.
    op.drop_constraint(
        "ck_activity_catalogue_table_domain",
        "activity_catalogue_items",
        type_="check",
    )
    op.drop_constraint(
        "ck_activity_catalogue_table",
        "activity_catalogue_items",
        type_="check",
    )
    op.drop_constraint(
        "ck_activity_catalogue_points",
        "activity_catalogue_items",
        type_="check",
    )

    # Preserve the existing column and its data.
    op.alter_column(
        "activity_catalogue_items",
        "table_name",
        new_column_name="type",
        existing_type=sa.String(length=16),
        existing_nullable=False,
    )

    # Convert old table values to the new activity types.
    op.execute("""
        UPDATE activity_catalogue_items
        SET type = CASE
            WHEN type IN ('TABLE_1', 'TABLE_2') THEN 'INTERNSHIP'
            WHEN type = 'TABLE_3' THEN 'FULL_TIME'
        END
    """)

    # Add the revised constraints.
    op.create_check_constraint(
        "ck_activity_catalogue_type",
        "activity_catalogue_items",
        "type IN ('INTERNSHIP', 'FULL_TIME')",
    )
    op.create_check_constraint(
        "ck_activity_catalogue_points",
        "activity_catalogue_items",
        "points >= 0",
    )
    op.create_check_constraint(
        "ck_activity_catalogue_domain_type",
        "activity_catalogue_items",
        """
        (domain = 'COMMON' AND type = 'INTERNSHIP') OR
        (domain IN ('DATA_SCIENCE', 'SOFTWARE_DEVELOPMENT')
         AND type IN ('INTERNSHIP', 'FULL_TIME'))
        """,
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_activity_catalogue_domain_type",
        "activity_catalogue_items",
        type_="check",
    )
    op.drop_constraint(
        "ck_activity_catalogue_type",
        "activity_catalogue_items",
        type_="check",
    )
    op.drop_constraint(
        "ck_activity_catalogue_points",
        "activity_catalogue_items",
        type_="check",
    )

    # Restore the original table classifications.
    op.execute("""
        UPDATE activity_catalogue_items
        SET type = CASE
            WHEN domain = 'COMMON' THEN 'TABLE_1'
            WHEN type = 'INTERNSHIP' THEN 'TABLE_2'
            WHEN type = 'FULL_TIME' THEN 'TABLE_3'
        END
    """)

    op.alter_column(
        "activity_catalogue_items",
        "type",
        new_column_name="table_name",
        existing_type=sa.String(length=16),
        existing_nullable=False,
    )

    op.create_check_constraint(
        "ck_activity_catalogue_table",
        "activity_catalogue_items",
        "table_name IN ('TABLE_1', 'TABLE_2', 'TABLE_3')",
    )
    op.create_check_constraint(
        "ck_activity_catalogue_points",
        "activity_catalogue_items",
        "points > 0",
    )
    op.create_check_constraint(
        "ck_activity_catalogue_table_domain",
        "activity_catalogue_items",
        """
        (table_name = 'TABLE_1' AND domain = 'COMMON') OR
        (table_name IN ('TABLE_2', 'TABLE_3')
         AND domain IN ('DATA_SCIENCE', 'SOFTWARE_DEVELOPMENT'))
        """,
    )
