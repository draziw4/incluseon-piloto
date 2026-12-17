import { useQuery } from "@tanstack/react-query"

import { getActiveCaseStudy } from "../api/get-active-case-study"
import { getTaskStatus } from "../api/get-task-status"

export function useTaskStatus(taskId: string | null) {
  return useQuery({
    queryKey: ["task-status", taskId],
    queryFn: () => getTaskStatus(taskId as string),
    enabled: !!taskId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === "SUCCESS" || status === "FAILURE" ? false : 3000
    },
  })
}

export function useActiveCaseStudy(studentId: string) {
  return useQuery({
    queryKey: ["active-case-study", studentId],
    queryFn: () => getActiveCaseStudy(studentId),
    enabled: !!studentId,
    // Só interessa ao abrir a página; depois, quem acompanha é useTaskStatus.
    staleTime: Infinity,
    gcTime: 0,
  })
}
