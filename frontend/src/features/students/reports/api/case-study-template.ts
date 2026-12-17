import { api } from "@/api/client"

import type { CaseStudyTemplate } from "../types/case-study-template"

const path = "/ai/case-study-template"

export async function getCaseStudyTemplate() {
  return (await api.get<CaseStudyTemplate>(path)).data
}

export async function updateCaseStudyTemplate(data: Pick<CaseStudyTemplate, "sections" | "allow_extra_sections">) {
  return (await api.put<CaseStudyTemplate>(path, data)).data
}

export async function restoreCaseStudyTemplate() {
  return (await api.delete<CaseStudyTemplate>(path)).data
}
