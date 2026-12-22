import json
from collections.abc import Iterable
from datetime import date, timedelta
from pathlib import Path

from date_utils import current_local_date, utc_to_local


# Definições dos instrumentais e documentos da PNEEI (Caderno Pedagógico 3,
# MEC 2026). O frontend usa uma cópia idêntica deste arquivo em
# frontend/src/features/students/assessments/pneei-instruments.json; um teste
# garante que as duas não divirjam.
_DEFINITIONS_PATH = Path(__file__).with_name("pneei_instruments.json")
INSTRUMENT_DEFINITIONS: dict[str, dict] = {
    definition["type"]: definition
    for definition in json.loads(_DEFINITIONS_PATH.read_text(encoding="utf-8"))
}
INSTRUMENT_FIELDS: dict[str, dict[str, dict]] = {
    instrument_type: {
        field["name"]: field
        for section in definition["sections"]
        for field in section["fields"]
    }
    for instrument_type, definition in INSTRUMENT_DEFINITIONS.items()
}

PLAN_TYPES = frozenset(
    instrument_type
    for instrument_type, definition in INSTRUMENT_DEFINITIONS.items()
    if definition["group"] == "plan"
)

# Instrumentais anteriores à PNEEI: continuam legíveis e editáveis, mas não
# podem mais ser criados.
LEGACY_TYPE_LABELS = {
    "parent_interview": "Entrevista com pais ou responsáveis (modelo anterior)",
    "school_interview": "Entrevista com equipe gestora e professores (modelo anterior)",
    "student_assessment": "Instrumento avaliativo do estudante (modelo anterior)",
}

INSTRUMENT_TYPE_LABELS = {
    **{key: definition["label"] for key, definition in INSTRUMENT_DEFINITIONS.items()},
    **LEGACY_TYPE_LABELS,
}

# Cada fonte do estudo de caso aceita o registro do modelo anterior enquanto
# não houver um registro no modelo novo.
CASE_STUDY_SOURCES = {
    "family_interview": "parent_interview",
    "pedagogical_observation": "student_assessment",
    "school_context_analysis": "school_interview",
}
CASE_STUDY_TYPES = (*CASE_STUDY_SOURCES, *CASE_STUDY_SOURCES.values())
REQUIRED_INSTRUMENT_TYPES = ("family_interview", "pedagogical_observation")

# Campos com nomes e endereços: aparecem na tela e no PDF, mas não são enviados
# à IA externa (LGPD: minimização).
IDENTIFYING_FIELDS = frozenset(
    {
        "interviewee_name",
        "participating_professionals",
        "interview_place",
        "observer_name",
        "participants",
        "father_name",
        "mother_name",
        "household_members",
        "informant_name",
        "aee_teacher_name",
        "school_coordinator_name",
        "school_name",
        "school_address",
        "responsible_professional",
        "student_name",
        "birth_date",
        "address",
        "regular_school",
        "resource_room_school",
        "aee_teacher",
    }
)

OBSERVATION_WINDOW = timedelta(days=183)
MAX_OBSERVATIONS = 5

# Dados clínicos do modelo anterior que não são enviados ao estudo de caso: a
# avaliação é pedagógica e não depende de laudo.
CLINICAL_LEGACY_FIELDS = frozenset(
    {
        "pregnancy_history",
        "childhood_development",
        "current_health",
        "has_health_diagnosis",
        "health_diagnosis_details",
        "uses_controlled_medication",
        "controlled_medication_details",
        "has_health_recommendation",
        "health_recommendation_details",
        "special_education_target",
        "other_condition",
        "medical_specialty",
    }
)

FIELD_LABELS = {
    "father_name": "Nome do pai",
    "father_education": "Escolaridade do pai",
    "father_profession": "Profissão do pai",
    "father_age": "Idade do pai",
    "mother_name": "Nome da mãe",
    "mother_education": "Escolaridade da mãe",
    "mother_profession": "Profissão da mãe",
    "mother_age": "Idade da mãe",
    "household_members_count": "Quantidade de pessoas que moram na casa",
    "household_members": "Pessoas que moram na casa",
    "family_workers": "Pessoas da família que trabalham",
    "pregnancy_history": "Histórico da gravidez",
    "childhood_development": "Desenvolvimento na infância",
    "current_health": "Estado de saúde atual",
    "has_health_diagnosis": "Existência de diagnóstico da área da saúde",
    "health_diagnosis_details": "Data e resultado do diagnóstico informado",
    "uses_controlled_medication": "Uso de medicamento controlado",
    "controlled_medication_details": "Medicamentos informados",
    "has_health_recommendation": "Existência de recomendação da área da saúde",
    "health_recommendation_details": "Recomendações da área da saúde",
    "attachment_person": "Pessoa de maior vínculo afetivo",
    "authority_person": "Pessoa que constitui maior referência de autoridade",
    "student_routine": "Rotina do estudante",
    "family_relationship": "Convívio familiar",
    "perceived_behavior_difficulties": "Dificuldades de comportamento percebidas pela família",
    "independent_activities": "Atividades realizadas com autonomia",
    "feeding_autonomy": "Autonomia na alimentação",
    "hygiene_autonomy": "Autonomia na higiene",
    "mobility_autonomy": "Locomoção e mobilidade",
    "safety_and_self_regulation": "Segurança física e autorregulação",
    "sensory_tolerance": "Tolerância a estímulos sensoriais",
    "school_start_age": "Idade em que começou a estudar",
    "school_difficulties": "Dificuldades apresentadas na escola",
    "has_repetition_or_dropout": "Existência de repetência ou abandono",
    "repetition_or_dropout_details": "Detalhes de repetência ou abandono",
    "difficult_subjects": "Disciplinas com maiores dificuldades",
    "family_leisure": "Lazer da família",
    "friendships": "Amizades e brincadeiras com pares",
    "school_engagement": "Interesse pela escola e pelas atividades",
    "informant_name": "Responsável pelas informações",
    "relationship_to_student": "Grau de parentesco com o estudante",
    "aee_teacher_name": "Professor do AEE",
    "school_coordinator_name": "Coordenador da escola",
    "interview_place": "Local do registro",
    "interview_date": "Data do registro",
    "school_name": "Nome da escola",
    "school_address": "Endereço da escola",
    "municipality": "Município",
    "inclusion_principles": "Princípios e valores sobre inclusão",
    "inclusion_practice": "Percepção e prática de inclusão",
    "inclusive_political_pedagogical_project": "Adequação inclusiva do projeto político-pedagógico",
    "physical_accessibility": "Acessibilidade física",
    "class_organization": "Organização das turmas",
    "pedagogical_accessibility_material": "Material pedagógico e de acessibilidade",
    "school_family_relationship": "Relação escola e família",
    "pedagogical_guidance": "Orientação pedagógica e planejamento",
    "continuing_education": "Formação continuada",
    "assessment_procedures": "Procedimentos de avaliação",
    "project_development": "Desenvolvimento de projetos",
    "study_groups": "Grupos de estudos",
    "discipline_and_difficulty_response": "Postura diante de indisciplina e dificuldades",
    "teacher_work_difficulties": "Dificuldades do professor no trabalho com o estudante",
    "identified_learning_and_style": "Aprendizagens e estilo de aprendizagem identificados",
    "inclusive_methodology": "Metodologia para diferentes estilos de aprendizagem",
    "class_and_teacher_interaction": "Interação da turma e do professor com o estudante",
    "school_activity_participation": "Participação nas atividades e espaços da escola",
    "aee_progress_expectations": "Expectativas de avanços com o AEE",
    "pedagogical_barriers": "Barreiras pedagógicas",
    "communication_barriers": "Barreiras comunicacionais",
    "attitudinal_barriers": "Barreiras atitudinais",
    "physical_and_sensory_barriers": "Barreiras físicas e sensoriais",
    "strategies_already_used": "Adaptações, recursos e estratégias já utilizados",
    "successful_strategies": "Estratégias que funcionaram e resultados",
    "unsuccessful_strategies": "Estratégias sem resultado e ajustes testados",
    "responsible_professional": "Profissional responsável pelo registro",
    "student_name": "Nome do estudante",
    "birth_date": "Data de nascimento",
    "school_entry_age": "Idade de ingresso na escola",
    "address": "Endereço do estudante",
    "regular_school": "Escola da classe comum",
    "grade_year": "Série ou ano",
    "class_and_shift": "Turma e turno",
    "school_network": "Rede de ensino",
    "school_entry_date": "Data de ingresso na unidade",
    "special_education_target": "Público-alvo da Educação Especial",
    "other_condition": "Outra condição informada",
    "involved_professionals": "Outros profissionais envolvidos",
    "medical_specialty": "Especialidade médica",
    "other_professional": "Outro profissional",
    "resource_room_school": "Escola que oferece a sala de recursos multifuncionais",
    "weekly_frequency": "Frequência semanal no AEE",
    "weekly_frequency_other": "Outra frequência semanal",
    "service_duration": "Tempo de atendimento",
    "service_duration_other": "Outro tempo de atendimento",
    "service_composition": "Composição do atendimento",
    "aee_teacher": "Professor do AEE",
    "case_description": "Descrição inicial do caso",
    "oral_explanation_comprehension": "Compreensão de explicações orais",
    "required_mediation": "Mediação visual, concreta ou tecnológica necessária",
    "task_initiation_and_completion": "Início e conclusão de atividades",
    "individual_and_group_participation": "Participação individual e coletiva",
    "response_when_requested": "Resposta quando solicitado",
    "attention_duration": "Tempo e condições de manutenção da atenção",
    "peer_interaction": "Interação com colegas",
    "adult_reference": "Busca do adulto como referência",
    "isolation_or_conflicts": "Isolamento ou conflitos frequentes",
    "functional_communication": "Comunicação funcional",
    "command_comprehension": "Compreensão de comandos simples e complexos",
    "materials_and_routines": "Organização de materiais e seguimento de rotinas",
    "constant_task_support": "Necessidade de ajuda constante para iniciar tarefas",
    "school_feeding_autonomy": "Autonomia na alimentação na escola",
    "school_hygiene_autonomy": "Autonomia na higiene na escola",
    "school_mobility": "Locomoção e mobilidade na escola",
    "physical_safety": "Segurança física",
    "emotional_behavioral_regulation": "Autorregulação emocional e comportamental",
    "school_sensory_tolerance": "Tolerância sensorial na escola",
    "communication_system": "Sistema linguístico utilizado na comunicação",
    "resources_already_used": "Recursos ou equipamentos já utilizados",
    "resources_needed": "Recursos ou equipamentos a providenciar",
    "curricular_accessibility_implications": "Implicações para a acessibilidade curricular",
    "student_interests": "Áreas de maior interesse",
    "preserved_skills": "Habilidades preservadas e potencialidades",
    "engagement_factors": "Estratégias e estímulos que favorecem o engajamento",
    "effective_mediation": "Formas eficazes de mediação",
    "initial_support_recommendations": "Necessidades de apoio e recomendações pedagógicas iniciais",
}

PROFILE_LABELS = {
    "perception": "Percepção",
    "attention": "Atenção",
    "memory": "Memória",
    "language": "Linguagem",
    "logical_reasoning": "Raciocínio lógico",
    "posture_mobility": "Postura, locomoção e manipulação de objetos",
    "laterality": "Lateralidade",
    "balance": "Equilíbrio",
    "spatiotemporal_orientation": "Orientação espaço-temporal",
    "motor_coordination": "Coordenação motora",
    "emotional_area": "Área emocional",
    "affective_area": "Área afetiva",
    "interpersonal_relationship": "Relacionamento interpessoal",
}

ANSWER_LABELS = {
    "sim": "Sim",
    "nao": "Não",
    "nao_informado": "Não informado",
    "deficiencia_visual": "Deficiência visual",
    "deficiencia_auditiva": "Deficiência auditiva",
    "deficiencia_intelectual": "Deficiência intelectual",
    "tea": "Transtorno do Espectro Autista (TEA)",
    "deficiencia_fisica": "Deficiência física",
    "altas_habilidades": "Altas habilidades/Superdotação",
    "outra_condicao": "Outra condição informada",
    "fonoaudiologo": "Fonoaudiólogo",
    "psicologo": "Psicólogo",
    "fisioterapeuta": "Fisioterapeuta",
    "psicopedagogo": "Psicopedagogo",
    "area_medica": "Área médica",
    "outro": "Outro",
    "2_vezes": "2 vezes por semana",
    "3_vezes": "3 vezes por semana",
    "outra": "Outra",
    "1_hora": "1 hora",
    "1h30": "1 hora e 30 minutos",
    "individual": "Atendimento individual",
    "grupo": "Atendimento em grupo",
    "sala_comum": "Atendimento na sala comum com a turma",
}


def instrument_field_label(field_name: str) -> str:
    direct_label = FIELD_LABELS.get(field_name)
    if direct_label:
        return direct_label

    for suffix, suffix_label in (
        ("_strengths", "habilidades observadas"),
        ("_difficulties", "dificuldades observadas"),
    ):
        if field_name.endswith(suffix):
            prefix = field_name.removesuffix(suffix)
            profile_label = PROFILE_LABELS.get(prefix)
            if profile_label:
                return f"{profile_label} - {suffix_label}"

    return field_name.replace("_", " ").capitalize()


def format_answer(value) -> str:
    if isinstance(value, list):
        return ", ".join(ANSWER_LABELS.get(str(item), str(item)) for item in value)
    return ANSWER_LABELS.get(str(value), str(value))


def _option_label(options: list[dict] | None, value) -> str:
    for option in options or []:
        if option["value"] == value:
            return option["label"]
    return str(value)


def format_field_answer(instrument_type: str, field_name: str, value) -> str:
    field = INSTRUMENT_FIELDS.get(instrument_type, {}).get(field_name)
    if field is None:
        return format_answer(value)
    if field["type"] == "rows":
        lines = []
        for row in value:
            cells = [
                f"{column['label']}: {_option_label(column.get('options'), row[column['name']])}"
                for column in field["columns"]
                if str(row.get(column["name"]) or "").strip()
            ]
            if cells:
                lines.append("\n    * " + "; ".join(cells))
        return "".join(lines)
    if isinstance(value, list):
        return ", ".join(_option_label(field.get("options"), item) for item in value)
    return _option_label(field.get("options"), value)


def field_label(instrument_type: str, field_name: str) -> str:
    field = INSTRUMENT_FIELDS.get(instrument_type, {}).get(field_name)
    if field is None:
        return instrument_field_label(field_name)
    # "Observações" só faz sentido junto da pergunta a que se refere.
    if field_name.endswith("_notes"):
        question = INSTRUMENT_FIELDS[instrument_type].get(field_name.removesuffix("_notes"))
        if question and question["type"] == "radio":
            return f"{question['label']} ({field['label'].lower()})"
    return field["label"]


def labeled_answer(instrument_type: str, field_name: str, value) -> str:
    return f"{_label_prefix(instrument_type, field_name)}{format_field_answer(instrument_type, field_name, value)}"


def _label_prefix(instrument_type: str, field_name: str) -> str:
    label = field_label(instrument_type, field_name)
    # Perguntas já terminam em "?"; "?:" ficaria errado no documento.
    return f"{label} " if label.endswith("?") else f"{label}: "


def _has_content(value) -> bool:
    if value is None:
        return False
    if isinstance(value, dict):
        return any(_has_content(item) for item in value.values())
    if isinstance(value, list):
        return any(_has_content(item) for item in value)
    return bool(str(value).strip())


def has_meaningful_answers(data: dict | None) -> bool:
    return bool(data) and any(_has_content(value) for value in data.values())


def invalid_answer_fields(instrument_type: str, data: dict) -> list[str]:
    """Campos desconhecidos ou com formato diferente do definido no instrumental."""
    fields = INSTRUMENT_FIELDS.get(instrument_type)
    if fields is None:  # modelo anterior
        return []

    invalid = []
    for name, value in data.items():
        field = fields.get(name)
        if field is None:
            invalid.append(name)
            continue
        allowed = {option["value"] for option in field.get("options", [])}
        if field["type"] == "rows":
            columns = {column["name"] for column in field["columns"]}
            valid = isinstance(value, list) and all(
                isinstance(row, dict)
                and set(row) <= columns
                and all(isinstance(cell, str) for cell in row.values())
                for row in value
            )
        elif field["type"] == "checkbox-group":
            valid = isinstance(value, list) and all(isinstance(item, str) and item in allowed for item in value)
        elif field["type"] == "radio":
            valid = isinstance(value, str) and (value == "" or value in allowed)
        else:
            valid = isinstance(value, str)
        if not valid:
            invalid.append(name)
    return invalid


def required_permission(instrument_type: str) -> str:
    """PAEE e PEI usam a permissão de planos; os demais, a de avaliações."""
    return "can_create_pei" if instrument_type in PLAN_TYPES else "can_create_assessment"


def _observation_date(assessment) -> date:
    try:
        return date.fromisoformat((assessment.assessment_data or {}).get("observation_date") or "")
    except (TypeError, ValueError):
        return utc_to_local(assessment.created_at).date()


def select_case_study_sources(assessments: Iterable, today: date | None = None) -> list:
    """Registros usados no estudo de caso, a partir da lista do mais novo ao mais antigo.

    Entrevista e análise: só o registro mais recente. Fichas de observação: até
    5 dos últimos 6 meses (ou a mais recente, se todas forem mais antigas),
    porque contextos diferentes se complementam.
    """
    by_type: dict[str, list] = {}
    for assessment in assessments:
        by_type.setdefault(assessment.assessment_type, []).append(assessment)

    selected = []
    for current_type, legacy_type in CASE_STUDY_SOURCES.items():
        records = by_type.get(current_type)
        if not records:
            selected.extend(by_type.get(legacy_type, [])[:1])
        elif current_type == "pedagogical_observation":
            ordered = sorted(records, key=_observation_date, reverse=True)
            limit = (today or current_local_date()) - OBSERVATION_WINDOW
            recent = [item for item in ordered if _observation_date(item) >= limit]
            selected.extend((recent or ordered[:1])[:MAX_OBSERVATIONS])
        else:
            selected.append(records[0])
    return selected


def missing_required_instruments(assessments: Iterable) -> list[str]:
    available = {assessment.assessment_type for assessment in assessments}
    return [
        item
        for item in REQUIRED_INSTRUMENT_TYPES
        if item not in available and CASE_STUDY_SOURCES[item] not in available
    ]


def missing_instruments_message(missing: Iterable[str]) -> str:
    labels = ", ".join(INSTRUMENT_TYPE_LABELS[item] for item in missing)
    return f"Preencha os instrumentais obrigatórios antes de gerar o estudo de caso. Faltam: {labels}."


def _professional_reference(assessment, include_name: bool) -> str:
    professional = getattr(assessment, "psychologist", None)
    if not professional:
        return "Não identificado"
    if include_name:
        return professional.name
    from access_policy import ROLE_LABELS

    return ROLE_LABELS.get(getattr(professional, "role", None), "Profissional da equipe")


def format_answers(assessment, include_names: bool = True) -> list[str]:
    instrument_type = assessment.assessment_type
    return [
        f"  - {labeled_answer(instrument_type, name, value)}"
        for name, value in (assessment.assessment_data or {}).items()
        if _has_content(value)
        and not (instrument_type in LEGACY_TYPE_LABELS and name in CLINICAL_LEGACY_FIELDS)
        and (include_names or name not in IDENTIFYING_FIELDS)
    ]


def format_instrument(assessment, include_professional_name: bool = True) -> str:
    professional = _professional_reference(assessment, include_professional_name)
    return "\n".join(
        [
            f"Instrumental: {INSTRUMENT_TYPE_LABELS.get(assessment.assessment_type, assessment.assessment_type)}",
            f"Data do registro: {assessment.created_at.strftime('%d/%m/%Y')}",
            f"Profissional responsável: {professional}",
            *format_answers(assessment, include_names=include_professional_name),
        ]
    )


def format_document(assessment) -> tuple[str, tuple[str, ...]]:
    """Texto do registro dividido em seções, e os títulos delas, para o PDF."""
    definition = INSTRUMENT_DEFINITIONS[assessment.assessment_type]
    data = assessment.assessment_data or {}
    blocks, titles = [], []
    for section in definition["sections"]:
        answers = [
            f"{_label_prefix(assessment.assessment_type, field['name'])}"
            f"{_format_document_answer(assessment.assessment_type, field, data[field['name']])}"
            for field in section["fields"]
            if _has_content(data.get(field["name"]))
        ]
        if answers:
            titles.append(section["title"])
            blocks.extend([section["title"], *answers])
    return "\n\n".join(blocks), tuple(titles)


def _format_document_answer(instrument_type: str, field: dict, value) -> str:
    if field["type"] == "date":
        try:
            return date.fromisoformat(value).strftime("%d/%m/%Y")
        except ValueError:
            return value
    # Uma linha em branco na resposta quebraria o parágrafo do PDF.
    text = format_field_answer(instrument_type, field["name"], value)
    return "\n".join(line for line in text.splitlines() if line.strip()) if field["type"] != "rows" else text
