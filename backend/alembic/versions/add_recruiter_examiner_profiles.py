"""add persistent recruiter and examiner onboarding profiles

Revision ID: d6a3f19b8c27
Revises: 2cb137ba15ea
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "d6a3f19b8c27"
down_revision = "2cb137ba15ea"
branch_labels = None
depends_on = None


def _create_profile_table(table_name: str, user_constraint: str, extra_columns: list[sa.Column]) -> None:
    op.create_table(
        table_name,
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        *extra_columns,
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("user_id", name=user_constraint),
    )


def upgrade() -> None:
    _create_profile_table(
        "recruiter_profiles",
        "uq_recruiter_profile_user",
        [
            sa.Column("mobile_number", sa.String(24), nullable=True),
            sa.Column("company_name", sa.String(160), nullable=True),
            sa.Column("company_type", sa.String(40), nullable=True),
            sa.Column("company_size", sa.String(80), nullable=True),
            sa.Column("founded_year", sa.String(4), nullable=True),
            sa.Column("company_website", sa.String(255), nullable=True),
            sa.Column("company_linkedin_url", sa.String(255), nullable=True),
            sa.Column("cin_or_gst_number", sa.String(64), nullable=True),
            sa.Column("headquarters_location", sa.String(160), nullable=True),
            sa.Column("hiring_locations", sa.String(500), nullable=True),
            sa.Column("work_mode", sa.String(24), nullable=True),
            sa.Column("company_overview", sa.Text(), nullable=True),
            sa.Column("designation", sa.String(160), nullable=True),
            sa.Column("linkedin_url", sa.String(255), nullable=True),
            sa.Column("hiring_mode", sa.String(24), nullable=True),
            sa.Column("target_roles", sa.String(500), nullable=True),
            sa.Column("expected_headcount", sa.String(80), nullable=True),
            sa.Column("compensation_range", sa.String(160), nullable=True),
            sa.Column("policy_accepted", sa.Boolean(), nullable=True),
        ],
    )
    _create_profile_table(
        "examiner_profiles",
        "uq_examiner_profile_user",
        [
            sa.Column("mobile_number", sa.String(24), nullable=True),
            sa.Column("category", sa.String(32), nullable=True),
            sa.Column("organization", sa.String(255), nullable=True),
            sa.Column("designation", sa.String(160), nullable=True),
            sa.Column("years_experience", sa.Numeric(4, 1), nullable=True),
            sa.Column("linkedin_url", sa.String(255), nullable=True),
            sa.Column("portfolio_or_scholar_url", sa.String(255), nullable=True),
            sa.Column("evaluation_domain", sa.String(32), nullable=True),
            sa.Column("specializations", sa.String(500), nullable=True),
            sa.Column("weekly_viva_capacity", sa.Integer(), nullable=True),
            sa.Column("preferred_time_window", sa.String(120), nullable=True),
            sa.Column("cv_drive_url", sa.String(512), nullable=True),
            sa.Column("coi_accepted", sa.Boolean(), nullable=True),
        ],
    )
    op.execute(
        """
        INSERT INTO recruiter_profiles (user_id)
        SELECT DISTINCT u.id
        FROM users AS u
        JOIN user_roles AS ur ON ur.user_id = u.id
        JOIN roles AS r ON r.id = ur.role_id
        WHERE r.name::text = 'RECRUITER'
        """
    )
    op.execute(
        """
        INSERT INTO examiner_profiles (user_id)
        SELECT DISTINCT u.id
        FROM users AS u
        JOIN user_roles AS ur ON ur.user_id = u.id
        JOIN roles AS r ON r.id = ur.role_id
        WHERE r.name::text = 'EXAMINER'
        """
    )


def downgrade() -> None:
    op.drop_table("examiner_profiles")
    op.drop_table("recruiter_profiles")
