import { api } from "@/api/client"

export async function deleteAIReport(reportId: number) {
  await api.delete(`/ai-reports/${reportId}`)
}
