"""Geração do estudo de caso e reescrita de seções com a IA."""

from services.ai.prompt_builder import (
    build_case_study_prompt,
    build_section_rewrite_prompt,
    restore_identifiers,
)
from services.ai.providers.openai_provider import AIProviderError, generate_json


def case_study_schema(template: dict) -> dict:
    """Uma chave por seção do modelo: a IA não consegue pular nem reordenar seções."""
    properties: dict = {
        f"section_{number}": {"type": "string", "description": f"Texto da seção: {section['title']}"}
        for number, section in enumerate(template["sections"], start=1)
    }
    if template["allow_extra_sections"]:
        properties["extra_sections"] = {
            "type": "array",
            "description": "Seções novas, só quando houver informação relevante que não caiba nas demais.",
            "items": {
                "type": "object",
                "properties": {"title": {"type": "string"}, "content": {"type": "string"}},
                "required": ["title", "content"],
                "additionalProperties": False,
            },
        }
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


def _clean(text: str, title: str, student) -> str:
    text = text.strip()
    first_line, _, remainder = text.partition("\n")
    if first_line.strip(" *#") == title:
        text = remainder.strip()
    return restore_identifiers(text, student)


async def generate_case_study(student, context: dict, template: dict) -> dict:
    prompt = build_case_study_prompt(student=student, template=template, **context)
    response = await generate_json(prompt, "estudo_de_caso", case_study_schema(template))
    content = response.pop("content")

    sections = [
        {"title": section["title"], "content": _clean(content[f"section_{number}"], section["title"], student)}
        for number, section in enumerate(template["sections"], start=1)
    ]
    for extra in content.get("extra_sections", [])[:2]:
        title = restore_identifiers(" ".join(extra["title"].split()), student)[:200]
        if title and extra["content"].strip():
            sections.append({"title": title, "content": _clean(extra["content"], title, student)})
    return {"sections": sections, **response}


async def rewrite_section(
    student, context: dict, template: dict, title: str, content: str, instruction: str
) -> str:
    prompt = build_section_rewrite_prompt(
        student=student,
        assessments=context["assessments"],
        template=template,
        title=title,
        content=content,
        instruction=instruction,
    )
    schema = {
        "type": "object",
        "properties": {"content": {"type": "string", "description": "Texto novo da seção, sem o título"}},
        "required": ["content"],
        "additionalProperties": False,
    }
    response = await generate_json(prompt, "secao_do_estudo_de_caso", schema)
    text = _clean(response["content"]["content"], title, student)
    if not text:
        raise AIProviderError("A IA não concluiu o texto. Tente novamente.")
    return text
