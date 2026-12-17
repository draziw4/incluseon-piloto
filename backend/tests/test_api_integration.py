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
                ("apoio", UserRole.SUPPORT_PROFESSIONAL),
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


if __name__ == "__main__":
    unittest.main()
