"""case study template, jobs and report sections

Revision ID: c8d9e0f1a2b3
Revises: a7c8d9e0f1b2
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "c8d9e0f1a2b3"
down_revision: Union[str, Sequence[str], None] = "a7c8d9e0f1b2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("ai_reports", sa.Column("sections", postgresql.JSONB(), nullable=True))
    op.create_table(
        "case_study_templates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("sections", postgresql.JSONB(), nullable=False),
        sa.Column("allow_extra_sections", sa.Boolean(), nullable=False),
        sa.Column("updated_by_id", sa.Integer(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["updated_by_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_table(
        "case_study_jobs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("student_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("error", sa.String(length=500), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_case_study_jobs_student_id", "case_study_jobs", ["student_id"])
    op.create_index("ix_case_study_jobs_user_id", "case_study_jobs", ["user_id"])
    op.create_index(
        "uq_case_study_jobs_active_student",
        "case_study_jobs",
        ["student_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'running')"),
    )


def downgrade() -> None:
    op.drop_table("case_study_jobs")
    op.drop_table("case_study_templates")
    op.drop_column("ai_reports", "sections")
