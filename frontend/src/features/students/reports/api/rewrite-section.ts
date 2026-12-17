import { api } from "@/api/client"

type RewriteSectionParams = {
  reportId: number
  title: string
  content: string
  instruction: string
}

/** Devolve uma sugestão de texto. Nada é salvo no relatório. */
export async function rewriteSection({ reportId, ...data }: RewriteSectionParams) {
  const response = await api.post<{ content: string }>(`/ai/reports/${reportId}/rewrite-section`, data)
  return response.data.content
}
