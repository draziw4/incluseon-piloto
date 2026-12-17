import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost:5432/test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-not-used-in-production")
os.environ.setdefault("OPENAI_API_KEY", "test-key")

from pydantic import ValidationError  # noqa: E402

from schemas.case_study_template import CaseStudyTemplateUpdate  # noqa: E402
from services.ai.providers import openai_provider  # noqa: E402
from services.ai.providers.openai_provider import AIProviderError, generate_json  # noqa: E402
from services.ai.report_service import case_study_schema, generate_case_study  # noqa: E402

STUDENT = SimpleNamespace(
    name="Fulana Fictícia",
    birth_date=None,
    school_name="Escola Teste",
    guardian_name="Beltrano",
    communication_notes=None,
    sensory_notes=None,
    general_observations=None,
)
TEMPLATE = {
    "sections": [
        {"title": "1. Quem é", "guidance": "", "example": ""},
        {"title": "2. Apoios", "guidance": "", "example": ""},
    ],
    "allow_extra_sections": True,
}


def openai_response(text: str, status: str = "completed"):
    return SimpleNamespace(
        status=status,
        output_text=text,
        model="modelo-teste",
        usage=SimpleNamespace(input_tokens=10, output_tokens=5, total_tokens=15),
    )


class CaseStudyGenerationTests(unittest.IsolatedAsyncioTestCase):
    def test_schema_requires_every_section_of_the_model(self):
        schema = case_study_schema(TEMPLATE)
        self.assertEqual(schema["required"], ["section_1", "section_2", "extra_sections"])
        self.assertNotIn("extra_sections", case_study_schema({**TEMPLATE, "allow_extra_sections": False})["required"])

    async def test_sections_follow_the_model_and_names_are_restored_locally(self):
        answer = {
            "section_1": "1. Quem é\n[ESTUDANTE] estuda na [ESCOLA].",
            "section_2": "Rotina visual.",
            "extra_sections": [{"title": "3. Interesses", "content": "Música."}, {"title": "Vazia", "content": " "}],
        }
        create = AsyncMock(return_value=openai_response(json.dumps(answer)))
        with patch.object(openai_provider.client.responses, "create", create):
            result = await generate_case_study(STUDENT, {"assessments": []}, TEMPLATE)

        self.assertEqual(
            result["sections"],
            [
                {"title": "1. Quem é", "content": "Fulana Fictícia estuda na Escola Teste."},
                {"title": "2. Apoios", "content": "Rotina visual."},
                {"title": "3. Interesses", "content": "Música."},
            ],
        )
        request = create.await_args.kwargs
        self.assertIs(request["store"], False)
        self.assertTrue(request["text"]["format"]["strict"])
        self.assertNotIn("Fulana", request["input"])

    async def test_truncated_answer_is_refused(self):
        create = AsyncMock(return_value=openai_response('{"content": "pela met', status="incomplete"))
        with patch.object(openai_provider.client.responses, "create", create):
            with self.assertRaises(AIProviderError):
                await generate_json("texto", "teste", {})

    def test_template_rejects_repeated_titles(self):
        with self.assertRaises(ValidationError):
            CaseStudyTemplateUpdate(sections=[{"title": "Apoios"}, {"title": "apoios "}])


if __name__ == "__main__":
    unittest.main()
