from celery import Celery
from config import settings

CASE_STUDY_TASK = "generate_case_study"

celery = Celery(
    "worker",
    broker=settings.redis_url,
    include=[
        "workers.ai_tasks"
    ]
)

celery.conf.update(
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    # O andamento fica no Postgres (case_study_jobs).
    task_ignore_result=True,
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
    task_soft_time_limit=300,
    task_time_limit=330,
)
