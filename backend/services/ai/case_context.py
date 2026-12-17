from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models.models import Assessment
from services.assessment_instruments import CASE_STUDY_TYPES, select_case_study_sources


async def get_case_study_context(db: AsyncSession, student_id: int) -> dict:
    """Reúne só os instrumentais autorizados como fonte do estudo de caso."""
    assessments_result = await db.execute(
        select(Assessment)
        .options(selectinload(Assessment.psychologist))
        .where(
            Assessment.student_id == student_id,
            Assessment.assessment_type.in_(CASE_STUDY_TYPES),
        )
        .order_by(Assessment.created_at.desc())
    )

    return {
        "assessments": select_case_study_sources(assessments_result.scalars().all()),
        "behavior_records": [],
        "goals": [],
        "appointments": [],
        "analytics": {},
    }
