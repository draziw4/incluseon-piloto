from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from access_policy import ToolAccess
from database import get_db
from dependencies import get_current_user
from models.models import CaseStudyJob, User
from permissions import require_tool
from services.ai.jobs import recover_job
from services.permissions_service import require_student_report_access

router = APIRouter(
    prefix="/tasks",
    tags=["Tasks"],
    dependencies=[Depends(require_tool(ToolAccess.AI_CASE_STUDIES))],
)

PUBLIC_STATUS = {"pending": "PENDING", "running": "STARTED", "done": "SUCCESS", "failed": "FAILURE"}


@router.get("/{task_id}")
async def get_task_status(
    task_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    job = await db.get(CaseStudyJob, task_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tarefa não encontrada")
    await require_student_report_access(db=db, user=current_user, student_id=job.student_id)

    await recover_job(db, job)
    return {"task_id": job.id, "status": PUBLIC_STATUS[job.status], "error": job.error}
