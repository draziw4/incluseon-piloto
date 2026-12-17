import { api } from "@/api/client"

import type { ReportSection, SavedAIReport } from "../types/saved-ai-report"

type UpdateAIReportParams = {
  reportId: number
  sections: ReportSection[]
  expectedRevision: number
}

export async function updateAIReport({ reportId, sections, expectedRevision }: UpdateAIReportParams) {
  const response = await api.patch<SavedAIReport>(
    `/ai-reports/${reportId}`,
    { sections, expected_revision: expectedRevision }
  )

  return response.data
}
