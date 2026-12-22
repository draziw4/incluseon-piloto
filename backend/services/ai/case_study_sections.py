"""Seções do estudo de caso: modelo padrão e conversão entre seções e texto."""

import re
from collections.abc import Iterable

# Ordem das quatro etapas do Caderno Pedagógico 3 da PNEEI. O administrador pode
# trocar títulos, orientações e exemplos pela tela do modelo.
DEFAULT_TEMPLATE_SECTIONS = (
    {
        "title": "1. Identificação do estudante e participantes",
        "guidance": "Apresente nome, idade, ano/série, turma e escola, e quem participou dos registros. Não mencione diagnóstico.",
        "example": "",
    },
    {
        "title": "2. Demandas individuais e escuta da família",
        "guidance": "Sintetize a rotina, a autonomia, as formas de comunicação, os interesses, a percepção da família sobre a escola e as expectativas. Identifique como relato da família.",
        "example": "",
    },
    {
        "title": "3. Observação pedagógica no cotidiano escolar",
        "guidance": "Analise interação, participação, compreensão, comunicação, autonomia e aprendizagens, indicando o nível de apoio, o contexto e a data de cada observação.",
        "example": "",
    },
    {
        "title": "4. Barreiras do contexto escolar",
        "guidance": "Organize por tipo: arquitetônicas, urbanísticas, nos transportes, comunicacionais, metodológicas, tecnológicas e atitudinais. Para cada barreira registrada, descreva a situação e o que ela causa na participação. Cite só os tipos com evidência.",
        "example": "",
    },
    {
        "title": "5. Potencialidades e demandas de apoio",
        "guidance": "Relacione cada potencialidade ao apoio que a favorece. Se houver evidências, fundamente a indicação de profissional de apoio escolar, intérprete de Libras, guia-intérprete ou outro serviço; se faltarem, diga o que precisa ser observado.",
        "example": "",
    },
    {
        "title": "6. Estratégias e recursos de acessibilidade",
        "guidance": "Para cada barreira ou demanda, apresente a ação, o serviço ou o apoio. Separe o que já foi registrado pela equipe do que é sugestão para análise da equipe.",
        "example": "",
    },
    {
        "title": "7. Encaminhamentos para o PAEE e o PEI",
        "guidance": "Indique os pontos que o PAEE deve detalhar e os que o PEI deve considerar, além da articulação com a família e a rede intersetorial. Finalize declarando que o estudo de caso subsidia o PAEE, elaborado pelo professor do AEE, e o PEI, elaborado pelo professor da sala comum em articulação com o AEE, e que deve ser atualizado continuamente.",
        "example": "",
    },
)

CASE_STUDY_SECTIONS = tuple(section["title"] for section in DEFAULT_TEMPLATE_SECTIONS)


def join_sections(sections: list[dict]) -> str:
    return "\n\n".join(f"{section['title']}\n{section['content']}".strip() for section in sections)


def split_sections(content: str, extra_titles: Iterable[str] = ()) -> list[dict]:
    """Divide em seções um relatório guardado só como texto."""
    titles = {*CASE_STUDY_SECTIONS, *extra_titles}
    sections: list[dict] = []
    current = {"title": "Apresentação", "lines": []}
    for line in content.splitlines():
        title = line.strip(" *#")
        # 5.4.x é a numeração do modelo anterior.
        if title in titles or re.match(r"^5\.4\.[1-8]\b", title):
            sections.append(current)
            current = {"title": title, "lines": []}
        else:
            current["lines"].append(line)
    sections.append(current)

    result = [
        {"title": section["title"][:200], "content": "\n".join(section["lines"]).strip()}
        for index, section in enumerate(sections)
        if index > 0 or "".join(section["lines"]).strip()
    ]
    if len(result) == 1 and result[0]["title"] == "Apresentação":
        result[0]["title"] = "Estudo de caso"
    return result
