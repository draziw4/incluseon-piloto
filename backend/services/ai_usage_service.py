from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.models import AIReport, CaseStudyJob
from services.redis_service import client as redis_client

MONTHLY_REPORT_LIMIT = 30
DAILY_REWRITE_LIMIT = 60


async def count_user_reports_this_month(db: AsyncSession, user_id: int) -> int:
    """Estudos gerados no mês, mais os que estão em andamento."""
    month_start = datetime.utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    reports = await db.scalar(
        select(func.count())
        .select_from(AIReport)
        .where(AIReport.created_by_id == user_id, AIReport.created_at >= month_start)
    )
    active = await db.scalar(
        select(func.count())
        .select_from(CaseStudyJob)
        .where(CaseStudyJob.user_id == user_id, CaseStudyJob.status.in_(("pending", "running")))
    )
    return (reports or 0) + (active or 0)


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
