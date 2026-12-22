from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, computed_field, model_validator

from services.ai.case_study_sections import split_sections

MIN_REPORT_LENGTH = 100

# O título ocupa uma linha só: é assim que o PDF reconhece cada seção.
SectionTitle = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200, pattern=r"^[^\r\n]+$")
]


class ReportSection(BaseModel):
    title: SectionTitle
    content: Annotated[str, StringConstraints(strip_whitespace=True, max_length=30_000)]


class AIReportUpdate(BaseModel):
    sections: list[ReportSection] = Field(min_length=1, max_length=40)
    expected_revision: int = Field(ge=1)

    @model_validator(mode="after")
    def validate_length(self):
        if sum(len(section.content) for section in self.sections) < MIN_REPORT_LENGTH:
            raise ValueError(f"O relatório precisa ter ao menos {MIN_REPORT_LENGTH} caracteres")
        return self


class SectionRewriteRequest(BaseModel):
    title: SectionTitle
    content: str = Field(max_length=30_000)
    instruction: str = Field(default="", max_length=1_000)


class SectionRewriteResponse(BaseModel):
    content: str


class AIReportRevisionResponse(BaseModel):
    revision: int
    sections: list[dict]
    author_name: str | None
    saved_at: datetime


class AIReportResponse(BaseModel):
    id: int
    student_id: int
    report_type: str
    content: str
    sections: list[dict] | None = None
    pdf_path: str | None = Field(exclude=True)
    model_used: str | None
    prompt_tokens: int | None
    completion_tokens: int | None
    total_tokens: int | None
    created_at: datetime
    updated_at: datetime
    revision: int

    @model_validator(mode="after")
    def fill_sections(self):
        if self.sections is None:
            self.sections = split_sections(self.content)
        return self

    @computed_field
    @property
    def pdf_available(self) -> bool:
        return bool(self.content)

    model_config = {
        "from_attributes": True
    }
