"""Registro de uso do sistema para o painel de atividade dos administradores.

Guarda apenas quem, quando, qual rota (com ids trocados por ":id") e o
resultado. Não guarda IP, corpo da requisição, parâmetros de busca nem
nenhum dado dos alunos (minimização, LGPD art. 6º, III).
"""

import asyncio
import logging
import re
from datetime import datetime, timedelta

from sqlalchemy import delete

from database import AsyncSessionLocal
from models.models import ActivityEvent

logger = logging.getLogger(__name__)

RETENTION_DAYS = 180
LOGIN_REFUSED = (401, 429)

_NUMERIC_SEGMENT = re.compile(r"/\d+(?=/|$)")
_UUID_SEGMENT = re.compile(r"/[0-9a-fA-F-]{20,}(?=/|$)")

# Primeiro segmento da rota -> ferramenta exibida no painel.
TOOL_BY_PREFIX = {
    "dashboard": "painel",
    "students": "alunos",
    "student-folders": "turmas",
    "appointments": "atendimentos",
    "behavior-records": "registros",
    "assessments": "avaliacoes",
    "timeline": "timeline",
    "student-progress-reports": "relatorios",
    "ai": "ia",
    "ai-reports": "ia",
    "tasks": "ia",
    "analytics": "analises",
    "pilot-feedback": "feedback",
    "users": "administracao",
    "admin": "administracao",
    "auth": "login",
    "notifications": "notificacoes",
}

_IGNORED_PATHS = {
    "/ready", "/health", "/openapi.json",
    "/auth/refresh", "/auth/me", "/auth/config", "/users/me",
}

_pending: set[asyncio.Task] = set()


def normalize_path(path: str, root_path: str = "") -> str:
    if root_path and path.startswith(root_path):
        path = path[len(root_path):] or "/"
    path = _UUID_SEGMENT.sub("/:id", path)
    path = _NUMERIC_SEGMENT.sub("/:id", path)
    return path[:200]


def tool_for_path(path: str) -> str:
    first = path.strip("/").split("/", 1)[0]
    if first == "students" and "/goals" in path:
        return "metas"
    return TOOL_BY_PREFIX.get(first, "outros")


def should_record(method: str, path: str, status_code: int, user_id: int | None) -> bool:
    if method in {"OPTIONS", "HEAD"} or path in _IGNORED_PATHS:
        return False
    if path.startswith("/notifications") and method == "GET":
        return False  # consulta automática a cada 30 s, não é uso real
    if path.startswith("/admin/activity") and status_code < 400:
        return False  # o próprio painel não entra nas estatísticas
    if user_id is not None:
        return True
    # Sem sessão: só tentativas de login que falharam e acessos negados.
    if path == "/auth/login" and status_code in LOGIN_REFUSED:
        return True
    return status_code == 403


async def _store(event: ActivityEvent) -> None:
    try:
        async with AsyncSessionLocal() as session:
            session.add(event)
            await session.commit()
    except Exception:  # o registro nunca pode derrubar a requisição
        logger.warning("activity_event_not_stored", exc_info=True)


def record_activity(
    *,
    method: str,
    path: str,
    root_path: str,
    status_code: int,
    duration_ms: float,
    user_id: int | None,
) -> None:
    normalized = normalize_path(path, root_path)
    if not should_record(method, normalized, status_code, user_id):
        return
    event = ActivityEvent(
        created_at=datetime.utcnow(),
        user_id=user_id,
        method=method[:10],
        path=normalized,
        tool=tool_for_path(normalized),
        status_code=status_code,
        duration_ms=int(duration_ms),
    )
    task = asyncio.create_task(_store(event))
    _pending.add(task)
    task.add_done_callback(_pending.discard)


async def prune_old_events(session) -> None:
    cutoff = datetime.utcnow() - timedelta(days=RETENTION_DAYS)
    await session.execute(delete(ActivityEvent).where(ActivityEvent.created_at < cutoff))
