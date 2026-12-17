import os
import unittest
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost:5432/test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-not-used-in-production")
os.environ.setdefault("OPENAI_API_KEY", "test-key")

from services.ai.prompt_builder import CASE_STUDY_SECTIONS, build_case_study_prompt  # noqa: E402
from services.assessment_instruments import (  # noqa: E402
    INSTRUMENT_DEFINITIONS,
    format_document,
    format_instrument,
    has_meaningful_answers,
    invalid_answer_fields,
    missing_required_instruments,
    required_permission,
    select_case_study_sources,
)

BACKEND = Path(__file__).resolve().parents[1]


def make_instrument(instrument_type: str, created_at=datetime(2026, 8, 20), **answers):
    return SimpleNamespace(
        assessment_type=instrument_type,
        assessment_data=answers,
        created_at=created_at,
        psychologist=SimpleNamespace(name="Profissional AEE"),
    )


class AssessmentInstrumentTests(unittest.TestCase):
    def test_frontend_and_backend_share_the_same_definitions(self):
        frontend = BACKEND.parent / "frontend/src/features/students/assessments/pneei-instruments.json"
        if not frontend.exists():
            self.skipTest("frontend não disponível neste ambiente")
        self.assertEqual(
            frontend.read_text(encoding="utf-8"),
            (BACKEND / "services/pneei_instruments.json").read_text(encoding="utf-8"),
        )

    def test_field_names_are_unique_and_conditions_point_to_real_options(self):
        for definition in INSTRUMENT_DEFINITIONS.values():
            fields = [field for section in definition["sections"] for field in section["fields"]]
            by_name = {field["name"]: field for field in fields}
            self.assertEqual(len(fields), len(by_name), definition["type"])
            for field in fields:
                if condition := field.get("showWhen"):
                    options = {item["value"] for item in by_name[condition["field"]]["options"]}
                    self.assertIn(condition.get("equals") or condition.get("includes"), options)

    def test_requires_family_interview_and_one_observation(self):
        family = make_instrument("family_interview", daily_routine="Rotina estável")
        self.assertEqual(missing_required_instruments([family]), ["pedagogical_observation"])
        observation = make_instrument("pedagogical_observation", interests="Música")
        self.assertEqual(missing_required_instruments([family, observation]), [])

    def test_previous_model_still_unlocks_the_case_study(self):
        legacy = [make_instrument("parent_interview"), make_instrument("student_assessment")]
        self.assertEqual(missing_required_instruments(legacy), [])

    def test_new_record_replaces_the_previous_model_as_source(self):
        new = make_instrument("family_interview", daily_routine="Nova")
        old = make_instrument("parent_interview", student_routine="Antiga")
        self.assertEqual(select_case_study_sources([old, new]), [new])

    def test_uses_up_to_five_observations_from_the_last_six_months(self):
        today = date(2026, 12, 16)
        recent = [make_instrument("pedagogical_observation", observation_date=f"2026-11-{day:02}") for day in range(1, 8)]
        old = make_instrument("pedagogical_observation", observation_date="2026-01-10")

        selected = select_case_study_sources([old, *recent], today=today)
        self.assertEqual(
            [item.assessment_data["observation_date"] for item in selected],
            ["2026-11-07", "2026-11-06", "2026-11-05", "2026-11-04", "2026-11-03"],
        )
        self.assertEqual(select_case_study_sources([old], today=today), [old])

    def test_formats_answers_with_human_labels(self):
        formatted = format_instrument(make_instrument(
            "school_context_analysis",
            support_services=["profissional_apoio"],
            barriers=[{"type": "atitudinal", "situation": "Baixa expectativa", "implication": ""}],
        ))
        self.assertIn("Profissional de apoio escolar", formatted)
        self.assertIn("Tipo de barreira: Atitudinal; Situação observada: Baixa expectativa", formatted)

    def test_clinical_data_from_the_previous_model_is_not_used(self):
        formatted = format_instrument(make_instrument(
            "parent_interview",
            controlled_medication_details="Medicamento X",
            health_diagnosis_details="Laudo Y",
            student_routine="Rotina estável",
        ))
        self.assertNotIn("Medicamento X", formatted)
        self.assertNotIn("Laudo Y", formatted)
        self.assertIn("Rotina estável", formatted)

    def test_rejects_unknown_fields_and_wrong_formats(self):
        self.assertEqual(
            invalid_answer_fields("pedagogical_observation", {
                "interacts_with_peers": "valor_inexistente",
                "observed_barriers": "atitudinal",
                "campo_extra": "x",
                "interests": "Música",
            }),
            ["interacts_with_peers", "observed_barriers", "campo_extra"],
        )
        self.assertEqual(
            invalid_answer_fields("aee_plan", {"barriers": [{"type": "atitudinal", "outra": "x"}]}),
            ["barriers"],
        )

    def test_empty_rows_do_not_count_as_answers(self):
        self.assertFalse(has_meaningful_answers({"barriers": [{"type": "", "situation": " "}], "actions": []}))
        self.assertTrue(has_meaningful_answers({"barriers": [{"type": "", "situation": "Escada"}]}))

    def test_plans_use_the_plan_permission(self):
        self.assertEqual(required_permission("aee_plan"), "can_create_pei")
        self.assertEqual(required_permission("individual_education_plan"), "can_create_pei")
        self.assertEqual(required_permission("family_interview"), "can_create_assessment")

    def test_document_is_split_in_sections_and_hides_empty_ones(self):
        content, titles = format_document(make_instrument("aee_plan", plan_date="2026-12-16", objectives="Ampliar a comunicação"))
        self.assertEqual(titles, ("Identificação", "Etapa I — Objetivos e organização do atendimento"))
        self.assertIn("Data de elaboração: 16/12/2026", content)

    def test_prompt_follows_the_stages_and_excludes_diagnosis_and_other_sources(self):
        student = SimpleNamespace(
            name="Fulana Fictícia",
            birth_date=date(2016, 1, 2),
            school_name="Escola Teste",
            guardian_name="Beltrano",
            diagnosis="Diagnóstico sigiloso",
            communication_notes=None,
            sensory_notes=None,
            general_observations=None,
        )
        prompt = build_case_study_prompt(
            student=student,
            assessments=[make_instrument(
                "family_interview", interviewee_name="Sicrana de Tal", daily_routine="Dado da entrevista"
            )],
            behavior_records=[SimpleNamespace()],
            goals=[SimpleNamespace()],
            appointments=[SimpleNamespace()],
            analytics={"records_count": 999},
        )
        for title in CASE_STUDY_SECTIONS:
            self.assertIn(title, prompt)
        self.assertIn("Dado da entrevista", prompt)
        self.assertIn("Ficha de Observação Pedagógica do Estudante: nenhum registro(s)", prompt)
        self.assertNotIn("Diagnóstico sigiloso", prompt)
        self.assertNotIn("999", prompt)
        self.assertNotIn("Sicrana", prompt)


if __name__ == "__main__":
    unittest.main()
