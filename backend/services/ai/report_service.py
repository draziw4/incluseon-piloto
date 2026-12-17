from services.ai.prompt_builder import (
    build_case_study_prompt,
    restore_identifiers,
)
from services.ai.case_context import get_case_study_context
from services.assessment_instruments import (
    missing_instruments_message,
    missing_required_instruments,
)

from services.ai.providers.openai_provider import (
    generate_text
)



async def generate_case_study(

    student,

    db
):

    context = await get_case_study_context(db, student.id)
    missing_instruments = missing_required_instruments(context["assessments"])
    if missing_instruments:
        raise ValueError(missing_instruments_message(missing_instruments))
    prompt = build_case_study_prompt(
        student=student,
        **context,
    )

    # =====================================
    # GENERATE
    # =====================================

    response = await generate_text(
        prompt
    )

    response["content"] = restore_identifiers(response.get("content"), student)
    return response
