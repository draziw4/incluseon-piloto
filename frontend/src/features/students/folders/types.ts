import type { Student } from "../types/student"

export type StudentFolder = {
  id: number
  owner_id: number
  name: string
  created_at: string
  can_manage: boolean
}

/** Fields a student receives when moved into this folder. */
export type StudentPlacement = {
  folder_id: number | null
  school_name?: string | null
  school_grade?: string | null
  class_group?: string | null
}

export type StudentFolderView = {
  key: string
  label: string
  description: string
  students: Student[]
  isCustom: boolean
  folderId?: number
  canManage: boolean
  placement: StudentPlacement
}
