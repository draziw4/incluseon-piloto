import { api } from "@/api/client"

import type { AIReportRevision } from "../types/saved-ai-report"

export async function getAIReportRevisions(reportId: number) {
  const response = await api.get<AIReportRevision[]>(`/ai-reports/${reportId}/revisions`)
  return response.data
}
