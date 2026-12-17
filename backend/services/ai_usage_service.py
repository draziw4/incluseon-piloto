from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.models import AIReport, CaseStudyJob
from services.redis_service import client as redis_client

MONTHLY_REPORT_LIMIT = 30
DAILY_REWRITE_LIMIT = 60


async def count_user_reports_this_month(db: AsyncSession, user_id: int) -> int:
    """Estudos gerados no mês, mais os que estão em andamento.

    Conta pelos pedidos, para que apagar um estudo não devolva a cota. Estudos
    sem pedido (modo demonstrativo ou anteriores à fila) contam pelo relatório.
    """
    month_start = datetime.utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    jobs = await db.scalar(
        select(func.count())
        .select_from(CaseStudyJob)
        .where(
            CaseStudyJob.user_id == user_id,
            or_(
                CaseStudyJob.status.in_(("pending", "running")),
                and_(CaseStudyJob.status == "done", CaseStudyJob.updated_at >= month_start),
            ),
        )
    )
    reports_without_job = await db.scalar(
        select(func.count())
        .select_from(AIReport)
        .where(
            AIReport.created_by_id == user_id,
            AIReport.created_at >= month_start,
            ~exists().where(CaseStudyJob.id == AIReport.task_id),
        )
    )
    return (jobs or 0) + (reports_without_job or 0)


async def register_section_rewrite(user_id: int) -> None:
    key = f"ai-rewrite:{user_id}:{datetime.utcnow():%Y-%m-%d}"
    async with redis_client.pipeline(transaction=True) as pipe:
        pipe.incr(key)
        pipe.expire(key, 60 * 60 * 24)
        used, _ = await pipe.execute()
    if used > DAILY_REWRITE_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Limite diário de reescritas com IA atingido. Você ainda pode editar o texto.",
        )
