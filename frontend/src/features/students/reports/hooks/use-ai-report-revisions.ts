import { useQuery } from "@tanstack/react-query"

import { getAIReportRevisions } from "../api/get-ai-report-revisions"

/** A versão atual entra na chave para a lista ser refeita depois de uma edição. */
export function useAIReportRevisions(reportId: number, currentRevision: number, enabled: boolean) {
  return useQuery({
    queryKey: ["ai-report-revisions", reportId, currentRevision],
    queryFn: () => getAIReportRevisions(reportId),
    enabled,
  })
}
