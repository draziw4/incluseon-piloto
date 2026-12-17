from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status
)

from sqlalchemy.ext.asyncio import AsyncSession

from typing import Annotated

from database import get_db
from access_policy import ToolAccess
from permissions import require_tool

from dependencies import get_current_user

from models.models import (
    User,
    AIReport,
)

from services.permissions_service import (
    require_student_permission
)

from workers.ai_tasks import (
    generate_case_study_task
)

from services.ai_usage_service import (
    count_user_reports_this_month
)
from services.redis_service import register_task_owner
from config import settings
from services.pdf.pdf_generator import delete_generated_report, generate_case_study_pdf
from services.ai.case_context import get_case_study_context
from services.ai.prompt_builder import (
    CASE_STUDY_SECTIONS,
    format_assessments,
)
from services.assessment_instruments import (
    labeled_answer,
    missing_instruments_message,
    missing_required_instruments,
)
from schemas.student import calculate_age


router = APIRouter(
    prefix="/ai",
    tags=["AI"],
    dependencies=[Depends(require_tool(ToolAccess.AI_CASE_STUDIES))],
)


@router.post(
    "/student/{student_id}/case-study"
)
async def generate_ai_case_study(
    student_id: int,

    db: Annotated[
        AsyncSession,
        Depends(get_db)
    ],

    current_user: Annotated[
        User,
        Depends(get_current_user)
    ]
):
    student = await require_student_permission(
        db=db,
        user=current_user,
        student_id=student_id,
        permission="can_generate_ai_report"
    )

    # =====================================
    # CHECK MONTHLY LIMIT
    # =====================================

    reports_this_month = await count_user_reports_this_month(
        db=db,
        user_id=current_user.id
    )

    MONTHLY_LIMIT = 30

    if reports_this_month >= MONTHLY_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Limite mensal de relatórios IA atingido"
        )

    context = await get_case_study_context(db, student.id)
    missing_instruments = missing_required_instruments(context["assessments"])
    if missing_instruments:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=missing_instruments_message(missing_instruments),
        )

    if settings.pilot_demo_mode:
        report_content = build_pilot_demo_report(student, context)
        pdf_path = generate_case_study_pdf(
            student_name=student.name,
            report_content=report_content,
            task_id=f"pilot-report-{uuid4()}",
        )
        report = AIReport(
            student_id=student.id,
            created_by_id=current_user.id,
            report_type="case_study",
            content=report_content,
            pdf_path=pdf_path,
            model_used="demonstração local (sem IA externa)",
            prompt_tokens=0,
            completion_tokens=0,
            total_tokens=0,
        )
        db.add(report)
        try:
            await db.commit()
            await db.refresh(report)
        except Exception:
            await db.rollback()
            delete_generated_report(pdf_path)
            raise

        return {
            "message": "Relatório demonstrativo gerado localmente",
            "task_id": None,
            "report_id": report.id,
            "already_generated": True,
            "demo_mode": True,
        }

    # =====================================
    # CREATE CELERY TASK
    # =====================================

    task = generate_case_study_task.delay(
        student.id,
        current_user.id
    )
    await register_task_owner(task.id, current_user.id, student.id)

    return {
        "message": "Relatório em processamento",
        "task_id": task.id,
        "already_generated": False
    }


def build_pilot_demo_report(student, context: dict) -> str:
    missing = "Não informado nos instrumentais"
    s1, s2, s3, s4, s5, s6, s7 = CASE_STUDY_SECTIONS

    def evidence(**fields_by_type: list[str]) -> str:
        lines = []
        for assessment in context["assessments"]:
            data = assessment.assessment_data or {}
            answers = [
                f"- {labeled_answer(assessment.assessment_type, name, data[name])}"
                for name in fields_by_type.get(assessment.assessment_type, [])
                if data.get(name) not in (None, "", [])
            ]
            if answers:
                lines.append(f"{assessment.title} ({assessment.created_at.strftime('%d/%m/%Y')})")
                lines.extend(answers)
        return "\n".join(lines) if lines else f"{missing}."

    return f"""Este documento foi consolidado localmente, sem envio de dados para IA externa. Ele reúne as evidências na ordem das etapas do Estudo de Caso; a análise deve ser feita e revisada pela equipe escolar, com articulação do professor do AEE.

{s1}
Nome: {student.name}
Idade: {calculate_age(student.birth_date) if student.birth_date else missing}
Escola: {student.school_name or missing}
Ano/série: {getattr(student, "school_grade", None) or missing}
Turma: {getattr(student, "class_group", None) or missing}

{evidence(
    family_interview=["interviewee_name", "relationship", "participating_professionals"],
    pedagogical_observation=["observer_name", "observed_context"],
    school_context_analysis=["participants"],
)}

{s2}
{evidence(
    family_interview=["daily_routine", "autonomous_activities", "supported_activities", "home_communication", "communication_forms", "expression_of_needs", "interests", "family_view_of_school", "better_participation", "expectations"],
    parent_interview=["student_routine", "independent_activities", "feeding_autonomy", "hygiene_autonomy", "mobility_autonomy", "school_engagement", "friendships"],
)}

{s3}
{evidence(
    pedagogical_observation=["interacts_with_peers", "interacts_with_staff", "collective_activities", "completes_tasks", "recess_participation", "expresses_feelings", "understands_instructions", "moves_around_school", "eats_at_school", "personal_care", "current_knowledge", "learning_needs"],
    student_assessment=["oral_explanation_comprehension", "required_mediation", "task_initiation_and_completion", "individual_and_group_participation", "peer_interaction", "functional_communication", "school_feeding_autonomy", "school_hygiene_autonomy", "school_mobility"],
)}

{s4}
{evidence(
    school_context_analysis=["barriers"],
    pedagogical_observation=["observed_barriers", "observed_barriers_description", "participation_obstacles"],
    family_interview=["perceived_barriers", "summary_barriers"],
    school_interview=["pedagogical_barriers", "communication_barriers", "attitudinal_barriers", "physical_and_sensory_barriers"],
)}

{s5}
{evidence(
    school_context_analysis=["strengths_supports", "support_services", "support_areas", "support_justification"],
    pedagogical_observation=["interests", "observed_strengths", "summary_strengths", "summary_supports"],
    family_interview=["strengths", "summary_strengths", "desired_supports"],
    student_assessment=["student_interests", "preserved_skills", "engagement_factors", "effective_mediation"],
)}

{s6}
{evidence(
    school_context_analysis=["actions", "intersectoral_articulation"],
    pedagogical_observation=["helpful_supports"],
    family_interview=["previous_strategies", "home_resources", "accessibility_resources"],
    school_interview=["strategies_already_used", "successful_strategies", "unsuccessful_strategies"],
    student_assessment=["resources_already_used", "resources_needed", "curricular_accessibility_implications"],
)}

{s7}
{evidence(
    family_interview=["family_participation", "summary_referrals"],
    pedagogical_observation=["summary_referrals"],
    student_assessment=["initial_support_recommendations"],
)}

No modo demonstrativo local, não é produzida uma conclusão por IA. O estudo de caso subsidia o PAEE, elaborado pelo professor do AEE, e o PEI, elaborado pelo professor da sala comum em articulação com o AEE. Ele deve ser atualizado continuamente.

Registros consultados

{format_assessments(context["assessments"])}"""
