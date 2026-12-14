from datetime import date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Date, and_, case, cast, desc, distinct, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from access_policy import ToolAccess
from database import get_db
from models.models import ActivityEvent, User, UserRole
from permissions import require_role, require_tool
from services.activity_service import LOGIN_REFUSED, prune_old_events

router = APIRouter(
    prefix="/admin",
    tags=["Admin"]
)

AdminUser = Annotated[User, Depends(require_role([UserRole.ADMIN]))]

LOCAL_TZ = "America/Sao_Paulo"


def _local_day(column):
    # created_at é UTC sem fuso; converte para o dia no horário de Brasília.
    return cast(func.timezone(LOCAL_TZ, func.timezone("UTC", column)), Date)


@router.get("/dashboard")
async def admin_dashboard(_admin: AdminUser):
    return {"message": "Área administrativa"}


@router.get(
    "/activity",
    dependencies=[Depends(require_tool(ToolAccess.ADMIN_ACTIVITY))],
)
async def activity_overview(
    _admin: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    days: Annotated[int, Query(ge=1, le=90)] = 7,
):
    await prune_old_events(db)
    await db.commit()

    since = datetime.utcnow() - timedelta(days=days)
    in_period = ActivityEvent.created_at >= since
    is_change = and_(
        ActivityEvent.method.in_(("POST", "PUT", "PATCH", "DELETE")),
        ActivityEvent.tool != "login",
    )
    is_denied = or_(
        ActivityEvent.status_code == 403,
        and_(ActivityEvent.path == "/auth/login", ActivityEvent.status_code.in_(LOGIN_REFUSED)),
    )
    day = _local_day(ActivityEvent.created_at)
    today = (datetime.utcnow() - timedelta(hours=3)).date()

    summary_row = (
        await db.execute(
            select(
                func.count(ActivityEvent.id),
                func.count(distinct(ActivityEvent.user_id)),
                func.count(distinct(case((day == today, ActivityEvent.user_id)))),
                func.count(case((is_change, 1))),
                func.count(case((is_denied, 1))),
                func.count(case((ActivityEvent.status_code >= 500, 1))),
            ).where(in_period)
        )
    ).one()

    daily_rows = (
        await db.execute(
            select(day, func.count(ActivityEvent.id), func.count(distinct(ActivityEvent.user_id)))
            .where(in_period)
            .group_by(day)
        )
    ).all()
    by_day = {row[0]: row for row in daily_rows}
    first_day = today - timedelta(days=days - 1)
    daily = []
    for offset in range(days):
        current: date = first_day + timedelta(days=offset)
        row = by_day.get(current)
        daily.append({
            "date": current.isoformat(),
            "events": row[1] if row else 0,
            "active_users": row[2] if row else 0,
        })

    tool_rows = (
        await db.execute(
            select(
                ActivityEvent.tool,
                func.count(ActivityEvent.id),
                func.count(distinct(ActivityEvent.user_id)),
                func.count(case((is_change, 1))),
            )
            .where(in_period, ActivityEvent.user_id.is_not(None))
            .group_by(ActivityEvent.tool)
            .order_by(desc(func.count(ActivityEvent.id)))
        )
    ).all()

    user_rows = (
        await db.execute(
            select(
                User.id,
                User.name,
                User.email,
                User.role,
                func.max(ActivityEvent.created_at),
                func.count(ActivityEvent.id),
                func.count(case((is_change, 1))),
                func.count(distinct(day)),
            )
            .join(ActivityEvent, ActivityEvent.user_id == User.id)
            .where(in_period)
            .group_by(User.id)
            .order_by(desc(func.max(ActivityEvent.created_at)))
        )
    ).all()

    top_tool_rows = (
        await db.execute(
            select(ActivityEvent.user_id, ActivityEvent.tool, func.count(ActivityEvent.id).label("n"))
            .where(in_period, ActivityEvent.user_id.is_not(None), ActivityEvent.tool != "login")
            .group_by(ActivityEvent.user_id, ActivityEvent.tool)
            .order_by(ActivityEvent.user_id, desc("n"))
        )
    ).all()
    top_tool: dict[int, str] = {}
    for user_id, tool, _count in top_tool_rows:
        top_tool.setdefault(user_id, tool)

    recent_rows = (
        await db.execute(
            select(ActivityEvent, User.name)
            .outerjoin(User, User.id == ActivityEvent.user_id)
            .where(in_period)
            .order_by(desc(ActivityEvent.created_at))
            .limit(60)
        )
    ).all()

    return {
        "days": days,
        "summary": {
            "events": summary_row[0],
            "active_users": summary_row[1],
            "active_users_today": summary_row[2],
            "changes": summary_row[3],
            "denied": summary_row[4],
            "errors": summary_row[5],
        },
        "daily": daily,
        "tools": [
            {"tool": tool, "events": events, "users": users, "changes": changes}
            for tool, events, users, changes in tool_rows
        ],
        "users": [
            {
                "id": user_id,
                "name": name,
                "email": email,
                "role": role.value if hasattr(role, "value") else role,
                "last_seen": last_seen.isoformat() + "Z",
                "events": events,
                "changes": changes,
                "active_days": active_days,
                "top_tool": top_tool.get(user_id),
            }
            for user_id, name, email, role, last_seen, events, changes, active_days in user_rows
        ],
        "recent": [
            {
                "id": event.id,
                "created_at": event.created_at.isoformat() + "Z",
                "user_name": user_name,
                "method": event.method,
                "path": event.path,
                "tool": event.tool,
                "status_code": event.status_code,
            }
            for event, user_name in recent_rows
        ],
    }
