import asyncio

from database import engine
from services.ai.jobs import process_job
from workers.celery_app import CASE_STUDY_TASK, celery


@celery.task(name=CASE_STUDY_TASK)
def generate_case_study_task(job_id: str) -> None:
    async def run():
        try:
            await process_job(job_id)
        finally:
            # Cada tarefa usa um event loop novo; conexões do anterior não servem.
            await engine.dispose()

    asyncio.run(run())
