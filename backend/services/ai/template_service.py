from sqlalchemy.ext.asyncio import AsyncSession

from models.models import CaseStudyTemplate
from services.ai.case_study_sections import DEFAULT_TEMPLATE_SECTIONS

TEMPLATE_ID = 1  # um modelo para toda a instituição


async def get_case_study_template(db: AsyncSession) -> dict:
    template = await db.get(CaseStudyTemplate, TEMPLATE_ID)
    if template is None:
        return {
            "sections": [dict(section) for section in DEFAULT_TEMPLATE_SECTIONS],
            "allow_extra_sections": True,
            "updated_at": None,
        }
    return {
        "sections": template.sections,
        "allow_extra_sections": template.allow_extra_sections,
        "updated_at": template.updated_at,
    }
