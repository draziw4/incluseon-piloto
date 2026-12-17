import unittest
from datetime import datetime

from pydantic import ValidationError

from schemas.ai_report import AIReportResponse, AIReportUpdate
from services.ai.case_study_sections import join_sections, split_sections
from services.pdf.pdf_generator import generate_case_study_pdf_bytes


class AIReportTests(unittest.TestCase):
    def test_rejects_report_content_that_is_too_short(self):
        with self.assertRaises(ValidationError):
            AIReportUpdate(sections=[{"title": "1. Síntese", "content": "Texto curto"}], expected_revision=1)

    def test_response_exposes_availability_without_internal_path(self):
        response = AIReportResponse(
            id=1,
            student_id=2,
            report_type="case_study",
            content="x" * 100,
            pdf_path="generated_reports/private.pdf",
            model_used="model",
            prompt_tokens=10,
            completion_tokens=20,
            total_tokens=30,
            created_at=datetime.now(),
            updated_at=datetime.now(),
            revision=1
        ).model_dump()

        self.assertTrue(response["pdf_available"])
        self.assertNotIn("pdf_path", response)

    def test_old_reports_are_split_into_sections(self):
        content = "Introdução\n\n5.4.1 Identificação\nTexto A\n\n5.4.2 Contexto\n\nTexto B"
        sections = split_sections(content)
        self.assertEqual(
            sections,
            [
                {"title": "Apresentação", "content": "Introdução"},
                {"title": "5.4.1 Identificação", "content": "Texto A"},
                {"title": "5.4.2 Contexto", "content": "Texto B"},
            ],
        )
        self.assertEqual(split_sections("Sem títulos")[0]["title"], "Estudo de caso")

    def test_section_title_cannot_break_the_document(self):
        with self.assertRaises(ValidationError):
            AIReportUpdate(
                sections=[{"title": "Título\ncom quebra", "content": "x" * 200}], expected_revision=1
            )

    def test_pdf_generation_accepts_special_characters_and_custom_sections(self):
        sections = [{"title": "Seção <nova> & própria", "content": "Observação <importante>."}]
        pdf = generate_case_study_pdf_bytes("João & Família", join_sections(sections), sections)
        self.assertEqual(pdf[:4], b"%PDF")

    def test_pdf_can_be_regenerated_without_persistent_storage(self):
        pdf = generate_case_study_pdf_bytes(
            student_name="Aluno Demonstração",
            report_content="Conteúdo sintético para validação. " * 10,
        )
        self.assertEqual(pdf[:4], b"%PDF")


if __name__ == "__main__":
    unittest.main()
