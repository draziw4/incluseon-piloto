export type TemplateSection = {
  title: string
  guidance: string
  example: string
}

export type CaseStudyTemplate = {
  sections: TemplateSection[]
  allow_extra_sections: boolean
  updated_at: string | null
  demo_mode: boolean
}
