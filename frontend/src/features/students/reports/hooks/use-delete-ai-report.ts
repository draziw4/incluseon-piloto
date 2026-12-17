import { useMutation, useQueryClient } from "@tanstack/react-query"

import { deleteAIReport } from "../api/delete-ai-report"

export function useDeleteAIReport(studentId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteAIReport,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["student-ai-reports", studentId] })
  })
}
