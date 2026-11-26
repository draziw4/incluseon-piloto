import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query"

import { api } from "@/api/client"
import type { PaginatedResponse } from "@/types/pagination"
import type { Student } from "../types/student"
import type { StudentFolderView, StudentPlacement } from "./types"

type StudentsPage = PaginatedResponse<Student>

export const STUDENT_DRAG_TYPE = "application/x-incluseon-student"

export function isStudentInFolder(student: Student, folder: StudentFolderView) {
  return folder.students.some((item) => item.id === student.id)
}

export function canDropIntoFolder(folder: StudentFolderView, isAdmin: boolean) {
  return !folder.isCustom || folder.canManage || isAdmin
}

async function moveStudent({ studentId, placement }: { studentId: number; placement: StudentPlacement }) {
  const response = await api.patch<Student>(`/students/${studentId}`, placement)
  return response.data
}

/** Moves a student between folders/turmas, updating the list before the server answers. */
export function useMoveStudent() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: moveStudent,
    onMutate: async ({ studentId, placement }) => {
      await queryClient.cancelQueries({ queryKey: ["students"] })
      const snapshots = queryClient.getQueriesData<StudentsPage>({ queryKey: ["students"] })

      queryClient.setQueriesData<StudentsPage>({ queryKey: ["students"] }, (page) =>
        page?.items
          ? {
              ...page,
              items: page.items.map((student) =>
                student.id === studentId ? { ...student, ...placement } : student,
              ),
            }
          : page,
      )

      return { snapshots }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(([key, data]: [QueryKey, StudentsPage | undefined]) => {
        queryClient.setQueryData(key, data)
      })
    },
    onSuccess: (student) => {
      queryClient.setQueryData(["student", String(student.id)], student)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  })
}
