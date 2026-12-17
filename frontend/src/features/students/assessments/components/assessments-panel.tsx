import { useState } from "react"

import { AlertCircle, Brain, Plus } from "lucide-react"

import { useAssessments } from "../hooks/use-assessments"
import { AssessmentCard } from "./assessment-card"
import { CreateAssessmentModal } from "./create-assement-modal"
import type { Assessment } from "../types/assessment"
import { caseStudyTypes, isPlanType, planTypes } from "../instrument-definitions"
import { getApiErrorMessage } from "@/routes/utils/get-api-error-message"
import { api } from "@/api/client"
import { useQueryClient } from "@tanstack/react-query"
import { LoadingSkeleton } from "@/components/loading-skeleton"

type Props = {
  studentId: string
  /** "case_study": entrevistas e fichas. "plan": PAEE e PEI. */
  group?: "case_study" | "plan"
  canManage?: boolean
}

const content = {
  case_study: {
    types: caseStudyTypes,
    title: "Instrumentais do estudo de caso",
    description: "Comece pela entrevista com a família e pelas fichas de observação. Depois, analise com a equipe as barreiras, as potencialidades e os apoios.",
    action: "Novo instrumental",
    emptyTitle: "Nenhum instrumental registrado",
    emptyDescription: "Os instrumentais são a base do estudo de caso, que orienta o PAEE e o PEI. Nenhum deles exige laudo ou diagnóstico.",
  },
  plan: {
    types: planTypes,
    title: "PAEE e PEI",
    description: "O PAEE é elaborado pelo professor do AEE a partir do estudo de caso. O PEI é elaborado pelo professor da sala comum com o AEE, um para cada componente curricular.",
    action: "Novo documento",
    emptyTitle: "Nenhum documento registrado",
    emptyDescription: "Comece pelo PAEE: as barreiras e os apoios registrados no estudo de caso já vêm preenchidos.",
  },
} as const

export function AssessmentsPanel({ studentId, group = "case_study", canManage = true }: Props) {
  const text = content[group]
  const [actionError, setActionError] = useState<string | null>(null)
  const [openModal, setOpenModal] = useState(false)
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null)
  const queryClient = useQueryClient()

  async function deleteAssessment(assessment: Assessment) {
    if (!window.confirm(`Excluir "${assessment.title}"? Esta ação não pode ser desfeita.`)) return
    try {
      setActionError(null)
      await api.delete(`/assessments/student/${studentId}/${assessment.id}`)
      await queryClient.invalidateQueries({ queryKey: ["assessments", studentId] })
    } catch (error) {
      setActionError(getApiErrorMessage(error))
    }
  }

  async function downloadPdf(assessment: Assessment) {
    try {
      setActionError(null)
      const response = await api.get(`/assessments/student/${studentId}/${assessment.id}/pdf`, { responseType: "blob" })
      const url = URL.createObjectURL(response.data)
      const link = document.createElement("a")
      link.href = url
      link.download = `${assessment.assessment_type}-${assessment.id}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      setActionError("Não foi possível baixar o PDF. Tente novamente.")
    }
  }

  const {
    data,
    isLoading,
    isError
  } = useAssessments(studentId)

  const records = Array.isArray(data) ? data : data?.items ?? []
  const assessments = records.filter(
    (record) => isPlanType(record.assessment_type) === (group === "plan")
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-xl font-bold text-blue-950">
            {text.title}
          </h2>

          <p className="text-sm text-zinc-500">
            {text.description}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => { setEditingAssessment(null); setOpenModal(true) }}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={18} />
            {text.action}
          </button>
        )}
      </div>

      {actionError && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <p>{actionError}</p>
        </div>
      )}

      {isLoading && (
        <LoadingSkeleton label="Carregando registros..." />
      )}

      {isError && (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-600">
          Não foi possível carregar os registros.
        </div>
      )}

      {!isLoading && !isError && assessments.length > 0 && (
        <div className="space-y-4">
          {assessments.map((assessment) => (
            <AssessmentCard
              key={assessment.id}
              assessment={assessment}
              canManage={canManage}
              onDownload={() => void downloadPdf(assessment)}
              onEdit={() => { setEditingAssessment(assessment); setOpenModal(true) }}
              onDelete={() => void deleteAssessment(assessment)}
            />
          ))}
        </div>
      )}

      {!isLoading && !isError && assessments.length === 0 && (
        <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-blue-100 bg-white p-8 text-center shadow-sm">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Brain size={28} />
          </div>

          <h3 className="text-lg font-bold text-blue-950">
            {text.emptyTitle}
          </h3>

          <p className="mt-1 max-w-md text-sm text-zinc-500">
            {text.emptyDescription}
          </p>

        </div>
      )}

      <CreateAssessmentModal
        studentId={studentId}
        open={openModal}
        onClose={() => { setOpenModal(false); setEditingAssessment(null) }}
        assessment={editingAssessment}
        types={text.types}
        records={records}
      />
    </div>
  )
}
