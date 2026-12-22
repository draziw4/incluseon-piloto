export type ReportSection = {
  title: string
  content: string
}

export type AIReportRevision = {
  revision: number
  sections: { title: string; content: string }[]
  author_name: string | null
  saved_at: string
}

export type SavedAIReport = {
  id: number
  student_id: number
  report_type: string
  content: string
  sections: ReportSection[]
  pdf_available: boolean
  model_used?: string | null
  prompt_tokens?: number | null
  completion_tokens?: number | null
  total_tokens?: number | null
  created_at: string
  updated_at: string
  revision: number
}
