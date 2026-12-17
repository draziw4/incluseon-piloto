import { api } from "@/api/client"

export async function getActiveCaseStudy(studentId: string) {
  const response = await api.get<{ task_id: string | null }>(`/ai/student/${studentId}/case-study/active`)
  return response.data.task_id
}
