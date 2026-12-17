export type GenerateCaseStudyResponse = {
  message: string
  task_id: string | null
  report_id?: number
  already_generated?: boolean
}

export type TaskStatusResponse = {
  task_id: string
  status: "PENDING" | "STARTED" | "SUCCESS" | "FAILURE"
  error?: string | null
}