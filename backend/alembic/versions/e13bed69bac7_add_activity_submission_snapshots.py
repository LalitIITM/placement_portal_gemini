"""add activity submission snapshots

Revision ID: e13bed69bac7
Revises: 97002b6c16c9
"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "e13bed69bac7"
down_revision: Union[str, Sequence[str], None] = "97002b6c16c9"
branch_labels = None
depends_on = None


# Original catalogue values, before the CSV-managed catalogue.
# Do not replace these point values with the new catalogue values.
LEGACY_ACTIVITIES = {
    "T1-DBMS-1": ("SQL Basic Certification (HackerRank)", 1, "COMMON", "INTERNSHIP"),
    "T1-DBMS-2": ("SQL Intermediate Certification (HackerRank)", 1, "COMMON", "INTERNSHIP"),
    "T1-DBMS-3": ("SQL Advanced Certification (HackerRank)", 2, "COMMON", "INTERNSHIP"),
    "T1-PDSA-1": ("PDSA Tasks Easy (20 LeetCode)", 1, "COMMON", "INTERNSHIP"),
    "T1-PDSA-2": ("PDSA Tasks Medium (25 LeetCode)", 2, "COMMON", "INTERNSHIP"),
    "T1-PDSA-3": ("PDSA Tasks Hard (10 LeetCode)", 4, "COMMON", "INTERNSHIP"),
    "T1-SYS-1": ("VM Task — Solve VMT1.x Series", 3, "COMMON", "INTERNSHIP"),
    "T1-CLD-1": ("Introduction to Cloud Computing / AWS Cloud Foundation", 3, "COMMON", "INTERNSHIP"),
    "T21-JAVA-1": ("Java Tasks Easy (HackerRank)", 1, "SOFTWARE_DEVELOPMENT", "INTERNSHIP"),
    "T21-JAVA-2": ("Java Tasks Medium (5 Badges)", 4, "SOFTWARE_DEVELOPMENT", "INTERNSHIP"),
    "T21-MAD-1": ("Build 4 GitHub Projects (Flask, Vue3)", 5, "SOFTWARE_DEVELOPMENT", "INTERNSHIP"),
    "T21-LNX-1": ("Linux Club Mandatory Activity", 10, "SOFTWARE_DEVELOPMENT", "INTERNSHIP"),
    "T21-SWE-1": (
        "Software Engineer Intern Certificate (HackerRank)",
        5,
        "SOFTWARE_DEVELOPMENT",
        "INTERNSHIP",
    ),
    "T22-KAG-1": ("Kaggle Regression Competition (RMSE <= 0.50)", 5, "DATA_SCIENCE", "INTERNSHIP"),
    "T22-KAG-2": ("Kaggle Classification Competition (Accuracy >= 80%)", 5, "DATA_SCIENCE", "INTERNSHIP"),
    "T22-MLC-1": ("Machine Learning Basics Certification", 15, "DATA_SCIENCE", "INTERNSHIP"),
    "T31-SYS-1": ("VM Tasks — Solve VMT2.x Series", 5, "SOFTWARE_DEVELOPMENT", "FULL_TIME"),
    "T31-EXR-1": ("Bash Track on Exercism (30 Problems)", 2, "SOFTWARE_DEVELOPMENT", "FULL_TIME"),
    "T31-EXR-2": ("Exercism Reputation > 100 Points", 3, "SOFTWARE_DEVELOPMENT", "FULL_TIME"),
    "T31-CLD-1": (
        "Associate Cloud Certification (AWS / Azure AZ-204 / GCP)",
        5,
        "SOFTWARE_DEVELOPMENT",
        "FULL_TIME",
    ),
    "T31-APP-1": (
        "4 Open-Source / FastAPI / React / RAG Chatbot GitHub Projects",
        5,
        "SOFTWARE_DEVELOPMENT",
        "FULL_TIME",
    ),
    "T31-WEB-1": ("Web Development Club Mandatory Activity", 10, "SOFTWARE_DEVELOPMENT", "FULL_TIME"),
    "T31-SWE-1": ("Software Engineer Certificate (HackerRank)", 10, "SOFTWARE_DEVELOPMENT", "FULL_TIME"),
    "T32-VIZ-1": ("Power BI / Tableau / Python Data Analysis Certification", 5, "DATA_SCIENCE", "FULL_TIME"),
    "T32-AIML-1": ("AI & ML Club Mandatory Activity", 10, "DATA_SCIENCE", "FULL_TIME"),
    "T32-DLP-1": ("DLP — NPPE 1 Score", 5, "DATA_SCIENCE", "FULL_TIME"),
    "T32-DLP-2": ("DLP — NPPE 2 Score", 5, "DATA_SCIENCE", "FULL_TIME"),
    "T32-DLP-3": ("DLP — NPPE 3 Score", 5, "DATA_SCIENCE", "FULL_TIME"),
    "T32-AWS-1": (
        "AWS Academy Data Engineering / ML / NLP / GenAI Foundations",
        10,
        "DATA_SCIENCE",
        "FULL_TIME",
    ),
}


def upgrade() -> None:
    op.add_column(
        "activity_point_submission_records",
        sa.Column("activity_title_snapshot", sa.String(255), nullable=True),
    )
    op.add_column(
        "activity_point_submission_records",
        sa.Column("activity_points_snapshot", sa.Integer(), nullable=True),
    )
    op.add_column(
        "activity_point_submission_records",
        sa.Column("activity_domain_snapshot", sa.String(32), nullable=True),
    )
    op.add_column(
        "activity_point_submission_records",
        sa.Column("activity_type_snapshot", sa.String(16), nullable=True),
    )
    op.add_column(
        "activity_point_submission_records",
        sa.Column("catalogue_version_snapshot", sa.Integer(), nullable=True),
    )

    submissions = sa.table(
        "activity_point_submission_records",
        sa.column("activity_id", sa.String(32)),
        sa.column("activity_title_snapshot", sa.String(255)),
        sa.column("activity_points_snapshot", sa.Integer()),
        sa.column("activity_domain_snapshot", sa.String(32)),
        sa.column("activity_type_snapshot", sa.String(16)),
    )

    connection = op.get_bind()

    for activity_id, values in LEGACY_ACTIVITIES.items():
        title, points, domain, activity_type = values

        connection.execute(
            submissions.update()
            .where(submissions.c.activity_id == activity_id)
            .where(submissions.c.activity_title_snapshot.is_(None))
            .values(
                activity_title_snapshot=title,
                activity_points_snapshot=points,
                activity_domain_snapshot=domain,
                activity_type_snapshot=activity_type,
            )
        )


def downgrade() -> None:
    op.drop_column(
        "activity_point_submission_records",
        "catalogue_version_snapshot",
    )
    op.drop_column(
        "activity_point_submission_records",
        "activity_type_snapshot",
    )
    op.drop_column(
        "activity_point_submission_records",
        "activity_domain_snapshot",
    )
    op.drop_column(
        "activity_point_submission_records",
        "activity_points_snapshot",
    )
    op.drop_column(
        "activity_point_submission_records",
        "activity_title_snapshot",
    )
