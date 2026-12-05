"""link portal examiner evaluations to one-on-one slots

Revision ID: b7c4d91e2a63
Revises: a91c7e42d605
"""

from alembic import op
import sqlalchemy as sa

revision = "b7c4d91e2a63"
down_revision = "a91c7e42d605"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "portal_examiner_evaluation_records",
        sa.Column("slot_id", sa.String(length=48), nullable=True),
    )
    op.create_foreign_key(
        "fk_portal_examiner_eval_slot_id",
        "portal_examiner_evaluation_records",
        "one_on_one_slot_records",
        ["slot_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_unique_constraint(
        "uq_portal_examiner_eval_slot",
        "portal_examiner_evaluation_records",
        ["slot_id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_portal_examiner_eval_slot",
        "portal_examiner_evaluation_records",
        type_="unique",
    )
    op.drop_constraint(
        "fk_portal_examiner_eval_slot_id",
        "portal_examiner_evaluation_records",
        type_="foreignkey",
    )
    op.drop_column(
        "portal_examiner_evaluation_records",
        "slot_id",
    )
