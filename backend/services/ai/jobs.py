"""Pedidos de estudo de caso.

O pedido é gravado no Postgres antes de ir para a fila, e o Postgres é a fonte da
verdade. A fila só avisa o worker: se o aviso se perder, a consulta de andamento
avisa de novo. Repetir o aviso é seguro, porque só um processo assume o pedido.
"""

import asyncio
import logging
from datetime import datetime, timedelta
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import and_, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import AsyncSessionLocal
from models.models import AIReport, CaseStudyJob, User
from services.ai.case_context import get_case_study_context
from services.ai.case_study_sections import join_sections
from services.ai.providers.openai_provider import AIProviderError
from services.ai.report_service import generate_case_study
from services.ai.template_service import get_case_study_template
from services.assessment_instruments import missing_instruments_message, missing_required_instruments
from services.notification_service import create_notification
from services.permissions_service import require_student_permission
from workers.celery_app import CASE_STUDY_TASK, celery

logger = logging.getLogger("incluseon.ai")

ACTIVE = ("pending", "running")
MAX_ATTEMPTS = 3
RESEND_AFTER = timedelta(seconds=30)
# Maior que o tempo máximo da chamada à IA (duas tentativas de 120 s).
STALE_AFTER = timedelta(minutes=6)
GENERIC_ERROR = "Não foi possível gerar o estudo de caso. Tente novamente."

_inline_tasks: set[asyncio.Task] = set()


async def get_active_job(db: AsyncSession, student_id: int) -> CaseStudyJob | None:
    result = await db.execute(
        select(CaseStudyJob).where(CaseStudyJob.student_id == student_id, CaseStudyJob.status.in_(ACTIVE))
    )
    return result.scalar_one_or_none()


async def create_job(db: AsyncSession, student_id: int, user_id: int) -> str:
    """Grava o pedido. Se o aluno já tem um em andamento, devolve o existente."""
    job = CaseStudyJob(id=str(uuid4()), student_id=student_id, user_id=user_id)
    db.add(job)
    try:
        await db.commit()
        return job.id
    except IntegrityError:
        await db.rollback()
        active = await get_active_job(db, student_id)
        if active is None:
            raise
        return active.id


async def dispatch_job(job_id: str) -> None:
    if settings.ai_jobs_inline:
        task = asyncio.create_task(process_job(job_id))
        _inline_tasks.add(task)
        task.add_done_callback(_inline_tasks.discard)
        return
    try:
        await asyncio.to_thread(celery.send_task, CASE_STUDY_TASK, args=[job_id], retry=False)
    except Exception:
        # O pedido continua gravado; a consulta de andamento avisa a fila de novo.
        logger.exception("case_study_dispatch_failed")


async def recover_job(db: AsyncSession, job: CaseStudyJob) -> None:
    """Reenvia um pedido cujo aviso se perdeu ou cujo worker caiu no meio."""
    now = datetime.utcnow()
    if job.status == "pending" and now - job.updated_at > RESEND_AFTER:
        job.updated_at = now
        await db.commit()
        await dispatch_job(job.id)
    elif job.status == "running" and now - job.updated_at > STALE_AFTER:
        if job.attempts >= MAX_ATTEMPTS:
            await _finish_failed(job.id, job.attempts, GENERIC_ERROR)
            await db.refresh(job)
        else:
            await dispatch_job(job.id)


async def _claim(job_id: str) -> CaseStudyJob | None:
    now = datetime.utcnow()
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            update(CaseStudyJob)
            .where(
                CaseStudyJob.id == job_id,
                CaseStudyJob.attempts < MAX_ATTEMPTS,
                or_(
                    CaseStudyJob.status == "pending",
                    and_(CaseStudyJob.status == "running", CaseStudyJob.updated_at < now - STALE_AFTER),
                ),
            )
            .values(status="running", attempts=CaseStudyJob.attempts + 1, updated_at=now)
            .returning(CaseStudyJob)
        )
        job = result.scalar_one_or_none()
        await db.commit()
        return job


def _finish(job_id: str, attempt: int, **values):
    """Só conclui se este processo ainda for o dono do pedido."""
    return (
        update(CaseStudyJob)
        .where(CaseStudyJob.id == job_id, CaseStudyJob.status == "running", CaseStudyJob.attempts == attempt)
        .values(updated_at=datetime.utcnow(), **values)
    )


async def _finish_failed(job_id: str, attempt: int, message: str) -> None:
    async with AsyncSessionLocal() as db:
        await db.execute(_finish(job_id, attempt, status="failed", error=message))
        await db.commit()


async def process_job(job_id: str) -> None:
    job = await _claim(job_id)
    if job is None:
        return
    try:
        await _generate(job)
    except AIProviderError as error:
        logger.warning("case_study_provider_failed", exc_info=error)
        await _finish_failed(job.id, job.attempts, str(error))
    except HTTPException as error:
        await _finish_failed(job.id, job.attempts, str(error.detail))
    except Exception:
        logger.exception("case_study_failed")
        await _finish_failed(job.id, job.attempts, GENERIC_ERROR)


async def _generate(job: CaseStudyJob) -> None:
    async with AsyncSessionLocal() as db:
        user = await db.get(User, job.user_id)
        # O acesso pode ter mudado entre o pedido e a execução.
        student = await require_student_permission(
            db=db, user=user, student_id=job.student_id, permission="can_generate_ai_report"
        )
        context = await get_case_study_context(db, student.id)
        missing = missing_required_instruments(context["assessments"])
        if missing:
            raise HTTPException(status_code=422, detail=missing_instruments_message(missing))
        template = await get_case_study_template(db)

    # Sem conexão aberta com o banco enquanto a IA responde.
    result = await generate_case_study(student, context, template)

    async with AsyncSessionLocal() as db:
        # Relatório, aviso e conclusão entram juntos ou não entram.
        finished = await db.execute(_finish(job.id, job.attempts, status="done"))
        if finished.rowcount == 0:
            return
        report = AIReport(
            task_id=job.id,
            student_id=job.student_id,
            created_by_id=job.user_id,
            report_type="case_study",
            content=join_sections(result["sections"]),
            sections=result["sections"],
            model_used=result["model"],
            prompt_tokens=result["prompt_tokens"],
            completion_tokens=result["completion_tokens"],
            total_tokens=result["total_tokens"],
        )
        db.add(report)
        await db.flush()
        await create_notification(
            db,
            recipient_user_id=job.user_id,
            event_type="case_study_ready",
            title="Estudo de caso pronto para revisão",
            message=f"O estudo de caso de {student.name} foi gerado. Revise antes de usar.",
            student_id=job.student_id,
            resource_type="ai_report",
            resource_id=report.id,
            action_url=f"/students/{job.student_id}?tab=reports",
        )
        await db.commit()
