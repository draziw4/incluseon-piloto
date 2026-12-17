from pathlib import Path
from html import escape
from io import BytesIO
import re

from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer
)

from reportlab.lib.styles import (
    getSampleStyleSheet,
    ParagraphStyle
)
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from config import settings
from services.ai.prompt_builder import CASE_STUDY_SECTIONS
from services.storage_service import delete_report, read_report, store_report


def generate_case_study_pdf(

    student_name: str,

    report_content: str,

    task_id: str
):

    # =====================================
    # CREATE DIRECTORY
    # =====================================

    reports_directory = Path(settings.reports_directory)
    reports_directory.mkdir(parents=True, exist_ok=True)

    # =====================================
    # FILE PATH
    # =====================================

    pdf_path = str(reports_directory / f"{task_id}.pdf")

    # =====================================
    # PDF CONFIG
    # =====================================

    _build_case_study_pdf(
        destination=pdf_path,
        student_name=student_name,
        report_content=report_content,
    )

    stored_reference = store_report(Path(pdf_path))
    if settings.storage_backend != "local":
        Path(pdf_path).unlink(missing_ok=True)
    return stored_reference


def generate_case_study_pdf_bytes(student_name: str, report_content: str) -> bytes:
    buffer = BytesIO()
    _build_case_study_pdf(
        destination=buffer,
        student_name=student_name,
        report_content=report_content,
    )
    return buffer.getvalue()


def generate_document_pdf_bytes(
    heading: str,
    student_name: str,
    content: str,
    section_titles: tuple[str, ...],
) -> bytes:
    """PDF de um instrumental, PAEE ou PEI."""
    buffer = BytesIO()
    _build_case_study_pdf(
        destination=buffer,
        student_name=student_name,
        report_content=content,
        heading=heading,
        section_titles=section_titles,
    )
    return buffer.getvalue()


def _build_case_study_pdf(
    destination,
    student_name: str,
    report_content: str,
    heading: str = "Estudo de Caso",
    section_titles: tuple[str, ...] = CASE_STUDY_SECTIONS,
) -> None:
    doc = SimpleDocTemplate(
        destination,
        pagesize=A4,
        rightMargin=54,
        leftMargin=54,
        topMargin=64,
        bottomMargin=54,
        title=f"{heading} - {student_name}",
        author="IncluseON"
    )

    styles = getSampleStyleSheet()

    elements = []

    # =====================================
    # TITLE
    # =====================================

    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Title"],
        textColor=colors.HexColor("#172554"),
        fontSize=20,
        leading=26,
        alignment=TA_CENTER,
        spaceAfter=10
    )
    body_style = ParagraphStyle(
        "ReportBody",
        parent=styles["BodyText"],
        textColor=colors.HexColor("#27272a"),
        fontSize=10.5,
        leading=16,
        spaceAfter=8
    )
    section_style = ParagraphStyle(
        "ReportSection",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#1d4ed8"),
        fontSize=13,
        leading=17,
        spaceBefore=10,
        spaceAfter=6,
        keepWithNext=True,
    )

    title = Paragraph(
        f"{escape(heading)}<br/><font size='12'>Aluno: {escape(student_name)}</font>",
        title_style
    )

    elements.append(title)

    elements.append(
        Spacer(1, 20)
    )

    # =====================================
    # REPORT CONTENT
    # =====================================

    paragraphs = report_content.split("\n\n")

    for paragraph in paragraphs:
        normalized = paragraph.strip().lstrip("#").strip()
        # O título da seção costuma vir colado ao texto: separa a primeira linha.
        first_line, _, remainder = normalized.partition("\n")
        title_line = first_line.strip(" *#")
        if title_line in section_titles:
            elements.append(Paragraph(escape(title_line), section_style))
            normalized = remainder.strip()
            if not normalized:
                continue
        # Relatórios antigos usam a numeração 5.4.x.
        style = section_style if re.match(r"^5\.4\.[1-8]\b", normalized) else body_style
        safe_content = escape(normalized).replace("\n", "<br/>")
        elements.append(Paragraph(safe_content or " ", style))

    # =====================================
    # BUILD PDF
    # =====================================

    doc.build(elements, onFirstPage=_draw_page, onLaterPages=_draw_page)

def _draw_page(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(colors.HexColor("#dbeafe"))
    canvas.line(54, 38, A4[0] - 54, 38)
    canvas.setFillColor(colors.HexColor("#64748b"))
    canvas.setFont("Helvetica", 8)
    canvas.drawString(54, 24, "IncluseON - Documento de apoio profissional")
    canvas.drawRightString(A4[0] - 54, 24, f"Página {doc.page}")
    canvas.restoreState()


def resolve_generated_report_path(
    pdf_path: str,
    reports_directory: Path | None = None
) -> Path | None:
    reports_root = (
        reports_directory or Path(settings.reports_directory)
    ).resolve()
    candidate = Path(pdf_path)

    if not candidate.is_absolute():
        candidate = Path.cwd() / candidate

    candidate = candidate.resolve()

    if not candidate.is_relative_to(reports_root):
        return None

    if candidate.suffix.lower() != ".pdf":
        return None

    return candidate


def delete_generated_report(
    pdf_path: str,
    reports_directory: Path | None = None
) -> bool:
    if reports_directory is not None:
        candidate = resolve_generated_report_path(pdf_path, reports_directory)
        if candidate is None:
            return False
        try:
            candidate.unlink(missing_ok=True)
        except OSError:
            return False
        return True
    return delete_report(pdf_path)


def read_generated_report(pdf_path: str) -> bytes | None:
    return read_report(pdf_path)
