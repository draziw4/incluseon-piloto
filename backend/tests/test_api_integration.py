"""Fluxos completos pela API, com PostgreSQL e Redis de verdade.

Só roda com INTEGRATION_DATABASE_URL definida (no CI ou num banco descartável).
Nunca aponte para um banco com dados reais: os testes criam e apagam registros.
"""

import os
import unittest
from uuid import uuid4

INTEGRATION_DATABASE_URL = os.getenv("INTEGRATION_DATABASE_URL")


@unittest.skipUnless(INTEGRATION_DATABASE_URL, "Banco temporário de integração não configurado")
class ApiIntegrationTests(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        from config import settings

        if settings.database_url != INTEGRATION_DATABASE_URL:
            raise RuntimeError("INTEGRATION_DATABASE_URL deve ser igual a DATABASE_URL")

    async def asyncSetUp(self):
        from httpx import ASGITransport, AsyncClient

        from database import AsyncSessionLocal
        from main import app
        from models.models import AccountStatus, User, UserRole
        from security import hash_password

        self.password = f"Senha-{uuid4()}"
        self.clients = {}
        self.user_ids = {}
        self.student_id = None
        self.addAsyncCleanup(self.clean_up)  # roda mesmo se a preparação falhar
        async with AsyncSessionLocal() as db:
            for key, role in (
                ("aee", UserRole.AEE),
                ("outro_aee", UserRole.AEE),
                ("psicologo", UserRole.PSYCHOLOGIST),
                ("apoio", UserRole.SUPPORT_PROFESSIONAL),
                ("admin", UserRole.ADMIN),
            ):
                user = User(
                    name=f"Teste {key}",
                    email=f"{key}-{uuid4().hex}@example.com",
                    password_hash=hash_password(self.password),
                    role=role,
                    account_status=AccountStatus.ACTIVE,
                )
                db.add(user)
                await db.flush()
                self.user_ids[key] = user.id
                self.clients[key] = AsyncClient(
                    transport=ASGITransport(app=app), base_url="http://testserver"
                )
                self.clients[key].email = user.email
            await db.commit()

        for client in self.clients.values():
            response = await client.post(
                "/auth/login", data={"username": client.email, "password": self.password}
            )
            self.assertEqual(response.status_code, 200, response.text)
            # A sessão fica nos cookies HttpOnly, guardados pelo próprio cliente.

        response = await self.clients["aee"].post(
            "/students", json={"name": "Aluno Fictício", "birth_date": "2016-05-10"}
        )
        self.assertIn(response.status_code, (200, 201), response.text)
        self.student_id = response.json()["id"]

    async def clean_up(self):
        import asyncio

        from sqlalchemy import delete

        from database import AsyncSessionLocal, engine
        from models.models import Student, User
        from services.redis_service import client as redis_client

        for client in self.clients.values():
            await client.aclose()
        await asyncio.sleep(0.1)  # gravação da trilha de atividade
        async with AsyncSessionLocal() as db:
            student = await db.get(Student, self.student_id) if self.student_id else None
            if student:
                await db.delete(student)
                await db.flush()
            await db.execute(delete(User).where(User.id.in_(self.user_ids.values())))
            await db.commit()
        await redis_client.aclose()
        await engine.dispose()

    async def create(self, client: str, assessment_type: str, data: dict):
        return await self.clients[client].post(
            f"/assessments/student/{self.student_id}",
            json={"title": "Registro de teste", "assessment_type": assessment_type, "assessment_data": data},
        )

    async def test_readiness_checks_the_database(self):
        response = await self.clients["aee"].get("/ready")
        self.assertEqual(response.json(), {"status": "ready", "version": "dev"})

    async def test_owner_edits_and_deletes_but_unlinked_professional_is_denied(self):
        url = f"/students/{self.student_id}"
        self.assertEqual((await self.clients["outro_aee"].get(url)).status_code, 403)
        self.assertEqual(
            (await self.clients["outro_aee"].patch(url, json={"name": "Invasão"})).status_code, 403
        )
        response = await self.clients["aee"].patch(url, json={"school_grade": "5º ano"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["school_grade"], "5º ano")
        self.assertIn((await self.clients["aee"].delete(url)).status_code, (200, 204))
        self.assertEqual((await self.clients["aee"].get(url)).status_code, 404)

    async def test_instrument_lifecycle(self):
        barriers = [{"type": "arquitetonica", "situation": "Biblioteca só por escada", "implication": "Não participa"}]
        response = await self.create("aee", "aee_plan", {"objectives": "Ampliar a participação", "barriers": barriers})
        self.assertEqual(response.status_code, 200, response.text)
        url = f"/assessments/student/{self.student_id}/{response.json()['id']}"

        listed = (await self.clients["aee"].get(f"/assessments/student/{self.student_id}")).json()
        self.assertEqual(listed[0]["assessment_data"]["barriers"], barriers)

        pdf = await self.clients["aee"].get(f"{url}/pdf")
        self.assertEqual(pdf.status_code, 200, pdf.text[:200])
        self.assertTrue(pdf.content.startswith(b"%PDF"))

        for method, kwargs in (("get", {}), ("patch", {"json": {"title": "Outro"}}), ("delete", {})):
            target = f"{url}/pdf" if method == "get" else url
            denied = await getattr(self.clients["outro_aee"], method)(target, **kwargs)
            self.assertEqual(denied.status_code, 403, method)

        changed_type = await self.clients["aee"].patch(url, json={"assessment_type": "family_interview"})
        self.assertEqual(changed_type.status_code, 422)
        renamed = await self.clients["aee"].patch(url, json={"title": "PAEE 2026"})
        self.assertEqual(renamed.json()["title"], "PAEE 2026")
        self.assertEqual((await self.clients["aee"].delete(url)).status_code, 204)

    async def test_invalid_instruments_are_refused(self):
        self.assertEqual((await self.create("aee", "parent_interview", {"student_routine": "x"})).status_code, 422)
        self.assertEqual((await self.create("aee", "family_interview", {})).status_code, 422)
        self.assertEqual((await self.create("aee", "family_interview", {"inexistente": "x"})).status_code, 422)
        self.assertEqual((await self.create("apoio", "family_interview", {"interests": "x"})).status_code, 403)

    async def test_plan_permission_is_independent_from_assessment_permission(self):
        from database import AsyncSessionLocal
        from models.models import StudentProfessional, StudentProfessionalRole

        async with AsyncSessionLocal() as db:
            db.add(StudentProfessional(
                student_id=self.student_id,
                user_id=self.user_ids["outro_aee"],
                role_in_student=StudentProfessionalRole.AEE,
                can_view=True,
                can_create_assessment=True,
                can_create_pei=False,
            ))
            await db.commit()
        self.assertEqual((await self.create("outro_aee", "family_interview", {"interests": "x"})).status_code, 200)
        self.assertEqual((await self.create("outro_aee", "individual_education_plan", {"content": "x"})).status_code, 403)

    async def test_case_study_requires_instruments(self):
        from unittest.mock import patch

        from routes import ai

        url = f"/ai/student/{self.student_id}/case-study"
        await self.create("aee", "family_interview", {"interests": "Música"})
        response = await self.clients["aee"].post(url)
        self.assertEqual(response.status_code, 422)
        self.assertIn("Ficha de Observação", response.json()["detail"])

        await self.create("aee", "pedagogical_observation", {
            "interacts_with_peers": "sem_apoio", "observed_barriers": ["atitudinal"],
        })
        with patch.object(ai.settings, "pilot_demo_mode", True):
            response = await self.clients["aee"].post(url)
        self.assertEqual(response.status_code, 200, response.text)
        reports = await self.clients["aee"].get(f"/ai-reports/student/{self.student_id}")
        content = reports.text
        self.assertIn("4. Barreiras do contexto escolar", content)
        self.assertIn("Interage com os colegas da turma: Sem apoio", content)

    async def fill_instruments(self):
        await self.create("aee", "family_interview", {"interests": "Música"})
        await self.create("aee", "pedagogical_observation", {"interacts_with_peers": "sem_apoio"})

    async def job(self):
        from sqlalchemy import select

        from database import AsyncSessionLocal
        from models.models import CaseStudyJob

        async with AsyncSessionLocal() as db:
            return await db.scalar(select(CaseStudyJob).where(CaseStudyJob.student_id == self.student_id))

    async def change_job(self, **values):
        from sqlalchemy import update

        from database import AsyncSessionLocal
        from models.models import CaseStudyJob

        async with AsyncSessionLocal() as db:
            await db.execute(update(CaseStudyJob).where(CaseStudyJob.student_id == self.student_id).values(**values))
            await db.commit()

    @staticmethod
    async def fake_ai(_prompt, _name, schema):
        content = {key: f"Texto de {key} sobre [ESTUDANTE]. " * 5 for key in schema["required"]}
        if "extra_sections" in content:
            content["extra_sections"] = []
        return {"content": content, "model": "teste", "prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}

    async def test_case_study_is_generated_once_and_edited_by_section(self):
        from unittest.mock import AsyncMock, patch

        from services.ai import jobs, report_service

        aee = self.clients["aee"]
        await self.fill_instruments()
        url = f"/ai/student/{self.student_id}/case-study"
        ai = AsyncMock(side_effect=self.fake_ai)
        with patch.object(jobs, "dispatch_job", AsyncMock()), patch.object(report_service, "generate_json", ai):
            with patch("routes.ai.dispatch_job", AsyncMock()):
                first = (await aee.post(url)).json()["task_id"]
                second = (await aee.post(url)).json()["task_id"]
            self.assertEqual(first, second)
            self.assertEqual((await aee.get(f"{url}/active")).json()["task_id"], first)
            self.assertEqual((await aee.get(f"/tasks/{first}")).json()["status"], "PENDING")
            self.assertEqual((await self.clients["outro_aee"].get(f"/tasks/{first}")).status_code, 403)
            # O mesmo aviso entregue duas vezes gera um relatório só.
            await jobs.process_job(first)
            await jobs.process_job(first)
        self.assertEqual(ai.await_count, 1)
        self.assertEqual((await aee.get(f"/tasks/{first}")).json()["status"], "SUCCESS")
        self.assertIsNone((await aee.get(f"{url}/active")).json()["task_id"])

        reports = (await aee.get(f"/ai-reports/student/{self.student_id}")).json()
        self.assertEqual(len(reports), 1)
        report = reports[0]
        self.assertEqual(len(report["sections"]), 7)
        self.assertIn("Aluno Fictício", report["sections"][0]["content"])
        notices = (await aee.get("/notifications")).text
        self.assertIn("Estudo de caso pronto para revisão", notices)

        sections = [*report["sections"][1:], {"title": "8. Seção nova", "content": "Acrescentada pela equipe."}]
        payload = {"sections": sections, "expected_revision": 1}
        edited = await aee.patch(f"/ai-reports/{report['id']}", json=payload)
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual(edited.json()["sections"], sections)
        self.assertEqual(edited.json()["revision"], 2)
        self.assertEqual((await aee.patch(f"/ai-reports/{report['id']}", json=payload)).status_code, 409)
        pdf = await aee.get(f"/ai-reports/{report['id']}/download")
        self.assertTrue(pdf.content.startswith(b"%PDF"))

        rewrite = f"/ai/reports/{report['id']}/rewrite-section"
        body = {"title": "8. Seção nova", "content": "Texto", "instruction": "Mais curto"}
        with patch.object(report_service, "generate_json", ai):
            response = await aee.post(rewrite, json=body)
            denied = await self.clients["outro_aee"].post(rewrite, json=body)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("Aluno Fictício", response.json()["content"])
        self.assertEqual(denied.status_code, 403)
        unchanged = (await aee.get(f"/ai-reports/student/{self.student_id}")).json()[0]
        self.assertEqual(unchanged["revision"], 2)

    async def test_appointment_in_the_next_hours_is_still_upcoming(self):
        from datetime import timedelta

        from date_utils import current_local_datetime

        aee = self.clients["aee"]
        for hours in (-1, 1):  # um já passou, outro é daqui a uma hora
            response = await aee.post("/appointments", json={
                "student_id": self.student_id,
                "appointment_type": "aee",
                "scheduled_at": (current_local_datetime() + timedelta(hours=hours)).isoformat(),
            })
            self.assertIn(response.status_code, (200, 201), response.text)
        summary = (await aee.get("/dashboard/summary")).json()
        self.assertEqual(summary["metrics"]["upcoming_appointments"], 1)
        self.assertEqual(len([r for r in summary["reminders"] if r["type"] == "appointment"]), 1)

    async def test_only_admin_and_linked_aee_delete_case_studies(self):
        from unittest.mock import AsyncMock, patch

        from sqlalchemy import func, select

        from database import AsyncSessionLocal
        from models.models import AIReportRevision, StudentProfessional, StudentProfessionalRole
        from services.ai import jobs, report_service

        aee, admin = self.clients["aee"], self.clients["admin"]
        await self.fill_instruments()
        async with AsyncSessionLocal() as db:
            # O psicólogo pode gerar e editar, mas não apagar.
            db.add(StudentProfessional(
                student_id=self.student_id,
                user_id=self.user_ids["psicologo"],
                role_in_student=StudentProfessionalRole.PSYCHOLOGIST,
                can_view=True,
                can_view_reports=True,
                can_generate_ai_report=True,
            ))
            await db.commit()

        async def generate():
            with patch("routes.ai.dispatch_job", AsyncMock()):
                job_id = (await aee.post(f"/ai/student/{self.student_id}/case-study")).json()["task_id"]
            with patch.object(report_service, "generate_json", AsyncMock(side_effect=self.fake_ai)):
                await jobs.process_job(job_id)
            return (await aee.get(f"/ai-reports/student/{self.student_id}")).json()[0]

        report = await generate()
        url = f"/ai-reports/{report['id']}"
        edit = {"sections": report["sections"], "expected_revision": 1}
        self.assertEqual((await self.clients["psicologo"].patch(url, json=edit)).status_code, 200)
        versions = (await aee.get(f"{url}/revisions")).json()
        self.assertEqual([(v["revision"], v["author_name"]) for v in versions], [(1, None)])
        self.assertEqual(versions[0]["sections"], report["sections"])
        self.assertEqual(versions[0]["saved_at"], report["created_at"])
        edit = {"sections": [{"title": "Título próprio", "content": "Texto novo. " * 20}], "expected_revision": 2}
        self.assertEqual((await aee.patch(url, json=edit)).status_code, 200)
        versions = (await aee.get(f"{url}/revisions")).json()
        self.assertEqual([v["revision"] for v in versions], [2, 1])
        self.assertIsNotNone(versions[0]["author_name"])
        self.assertIsNone(versions[1]["author_name"])
        self.assertEqual((await self.clients["outro_aee"].get(f"{url}/revisions")).status_code, 403)
        for denied in ("psicologo", "apoio", "outro_aee"):
            self.assertEqual((await self.clients[denied].delete(url)).status_code, 403, denied)

        self.assertEqual((await aee.delete(url)).status_code, 204)
        self.assertEqual((await aee.delete(url)).status_code, 404)
        self.assertEqual((await aee.get(f"/ai-reports/student/{self.student_id}")).json(), [])
        async with AsyncSessionLocal() as db:
            revisions = await db.scalar(
                select(func.count()).select_from(AIReportRevision).where(AIReportRevision.report_id == report["id"])
            )
        self.assertEqual(revisions, 0)
        # Apagar não devolve a cota: a geração já foi paga.
        self.assertEqual((await aee.get("/ai/usage/me")).json()["used_this_month"], 1)

        report = await generate()
        self.assertEqual((await aee.get("/ai/usage/me")).json()["used_this_month"], 2)
        self.assertEqual((await admin.delete(f"/ai-reports/{report['id']}")).status_code, 204)

    async def test_lost_or_interrupted_jobs_recover(self):
        from datetime import datetime, timedelta
        from unittest.mock import AsyncMock, patch

        from services.ai import jobs, report_service

        aee = self.clients["aee"]
        await self.fill_instruments()
        with patch("routes.ai.dispatch_job", AsyncMock()):
            job_id = (await aee.post(f"/ai/student/{self.student_id}/case-study")).json()["task_id"]

        dispatch = AsyncMock()
        with patch.object(jobs, "dispatch_job", dispatch):
            await aee.get(f"/tasks/{job_id}")
            dispatch.assert_not_awaited()
            await self.change_job(updated_at=datetime.utcnow() - timedelta(minutes=1))
            await aee.get(f"/tasks/{job_id}")
            await aee.get(f"/tasks/{job_id}")
            dispatch.assert_awaited_once_with(job_id)

            # Worker caiu na última tentativa: o pedido falha e libera um novo.
            await self.change_job(status="running", attempts=3, updated_at=datetime.utcnow() - timedelta(minutes=10))
            self.assertEqual((await aee.get(f"/tasks/{job_id}")).json()["status"], "FAILURE")

        await self.change_job(status="running", attempts=1, updated_at=datetime.utcnow())
        with patch.object(report_service, "generate_json", AsyncMock(side_effect=self.fake_ai)) as ai:
            await jobs.process_job(job_id)  # outro processo ainda está trabalhando
            ai.assert_not_awaited()
            await self.change_job(updated_at=datetime.utcnow() - timedelta(minutes=10))
            await jobs.process_job(job_id)
        self.assertEqual((await self.job()).status, "done")

    async def test_provider_failure_is_explained(self):
        from unittest.mock import AsyncMock, patch

        from services.ai import jobs, report_service
        from services.ai.providers.openai_provider import AIProviderError

        await self.fill_instruments()
        with patch("routes.ai.dispatch_job", AsyncMock()):
            job_id = (await self.clients["aee"].post(f"/ai/student/{self.student_id}/case-study")).json()["task_id"]
        with patch.object(report_service, "generate_json", AsyncMock(side_effect=AIProviderError("Sem saldo"))):
            await jobs.process_job(job_id)
        status = (await self.clients["aee"].get(f"/tasks/{job_id}")).json()
        self.assertEqual((status["status"], status["error"]), ("FAILURE", "Sem saldo"))

    async def test_only_admin_changes_the_case_study_model(self):
        url = "/ai/case-study-template"
        default = (await self.clients["aee"].get(url)).json()
        self.assertEqual(len(default["sections"]), 7)
        payload = {"sections": [{"title": "1. Quem é", "guidance": "Breve", "example": ""}], "allow_extra_sections": False}
        self.assertEqual((await self.clients["aee"].put(url, json=payload)).status_code, 403)
        self.assertEqual((await self.clients["apoio"].get(url)).status_code, 403)
        saved = await self.clients["admin"].put(url, json=payload)
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertEqual((await self.clients["aee"].get(url)).json()["sections"], payload["sections"])
        restored = await self.clients["admin"].delete(url)
        self.assertEqual(restored.json()["sections"], default["sections"])


if __name__ == "__main__":
    unittest.main()
