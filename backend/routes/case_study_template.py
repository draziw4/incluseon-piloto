from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from access_policy import ToolAccess
from config import settings
from database import get_db
from models.models import CaseStudyTemplate, User, UserRole
from permissions import require_role, require_tool
from schemas.case_study_template import CaseStudyTemplateResponse, CaseStudyTemplateUpdate
from services.ai.template_service import TEMPLATE_ID, get_case_study_template

router = APIRouter(
    prefix="/ai/case-study-template",
    tags=["AI"],
    dependencies=[Depends(require_tool(ToolAccess.AI_CASE_STUDIES))],
)

AdminUser = Annotated[User, Depends(require_role([UserRole.ADMIN]))]
Database = Annotated[AsyncSession, Depends(get_db)]


async def _response(db: AsyncSession) -> CaseStudyTemplateResponse:
    return CaseStudyTemplateResponse(**await get_case_study_template(db), demo_mode=settings.pilot_demo_mode)


@router.get("", response_model=CaseStudyTemplateResponse)
async def read_template(db: Database):
    return await _response(db)


@router.put("", response_model=CaseStudyTemplateResponse)
async def update_template(data: CaseStudyTemplateUpdate, admin: AdminUser, db: Database):
    await db.merge(
        CaseStudyTemplate(
            id=TEMPLATE_ID,
            sections=[section.model_dump() for section in data.sections],
            allow_extra_sections=data.allow_extra_sections,
            updated_by_id=admin.id,
        )
    )
    await db.commit()
    return await _response(db)


@router.delete("", response_model=CaseStudyTemplateResponse)
async def restore_default_template(_admin: AdminUser, db: Database):
    template = await db.get(CaseStudyTemplate, TEMPLATE_ID)
    if template:
        await db.delete(template)
        await db.commit()
    return await _response(db)
