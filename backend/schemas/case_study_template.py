from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, model_validator

from schemas.ai_report import SectionTitle


class TemplateSection(BaseModel):
    title: SectionTitle
    guidance: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2_000)] = ""
    example: Annotated[str, StringConstraints(strip_whitespace=True, max_length=6_000)] = ""


class CaseStudyTemplateUpdate(BaseModel):
    sections: list[TemplateSection] = Field(min_length=1, max_length=15)
    allow_extra_sections: bool = True

    @model_validator(mode="after")
    def validate_unique_titles(self):
        titles = [section.title.lower() for section in self.sections]
        if len(titles) != len(set(titles)):
            raise ValueError("Cada seção precisa de um título diferente")
        return self


class CaseStudyTemplateResponse(BaseModel):
    sections: list[TemplateSection]
    allow_extra_sections: bool
    updated_at: datetime | None
    # No modo demonstrativo o relatório é montado sem IA e não usa o modelo.
    demo_mode: bool
