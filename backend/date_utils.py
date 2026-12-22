from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo


APP_TIMEZONE = ZoneInfo("America/Fortaleza")


def current_local_datetime() -> datetime:
    """Hora local sem fuso, como os atendimentos são gravados."""
    return datetime.now(APP_TIMEZONE).replace(tzinfo=None)


def utc_to_local(value: datetime) -> datetime:
    """Converte o created_at do banco (UTC sem fuso) para a hora local."""
    return value.replace(tzinfo=UTC).astimezone(APP_TIMEZONE).replace(tzinfo=None)


def current_local_date() -> date:
    return current_local_datetime().date()
