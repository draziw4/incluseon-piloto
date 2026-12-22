import { useEffect, useState } from "react"

import {
  AlertCircle,
  FileText,
  Loader2,
  Sparkles
} from "lucide-react"

import { useQueryClient } from "@tanstack/react-query"
import { Link } from "react-router-dom"

import { getApiErrorMessage } from "@/routes/utils/get-api-error-message"

import { useGenerateCaseStudy } from "../hooks/use-generate-case-study"
import { useActiveCaseStudy, useTaskStatus } from "../hooks/use-task-status"
import { useStudentAIReports } from "../hooks/use-student-id-reports"
import { useAIUsage } from "../hooks/use-ai-usage"
import { useDeleteAIReport } from "../hooks/use-delete-ai-report"

import { AIUsageCard } from "./ai-usage-card"
import { ReportHistory } from "./report-history"
import { EditAIReportModal } from "./edit-ai-report-modal"
import type { SavedAIReport } from "../types/saved-ai-report"
import { downloadAIReport } from "../api/download-ai-report"
import { parseServerDate } from "@/utils/server-date"
import { hasTool } from "@/features/auth/access"
import { useAuth } from "@/features/auth/hooks/use-auth"
import { useStudentProfessionals } from "../../team/hooks/use-student-professionals"
import { useStudent } from "../../hooks/use-student"
import { useAssessments } from "../../assessments/hooks/use-assessments"
import {
  instrumentDefinitions,
  caseStudySources,
} from "../../assessments/instrument-definitions"
import { LoadingSkeleton } from "@/components/loading-skeleton"

type Props = {
  studentId: string
}

export function AIReportsPanel({ studentId }: Props) {
  const [taskId, setTaskId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [dismissedTaskId, setDismissedTaskId] = useState<string | null>(null)
  const [editingReport, setEditingReport] = useState<SavedAIReport | null>(null)
  const [downloadingReportId, setDownloadingReportId] = useState<number | null>(null)
  const { user } = useAuth()
  const { data: student } = useStudent(studentId)
  const { data: professionals } = useStudentProfessionals(studentId)
  const { data: assessmentsData, isLoading: isLoadingAssessments } = useAssessments(studentId)
  const assessments = Array.isArray(assessmentsData) ? assessmentsData : assessmentsData?.items ?? []
  const completedInstrumentTypes = new Set(assessments.map((assessment) => assessment.assessment_type))
  const sources = caseStudySources.map((source) => ({
    ...source,
    completed: completedInstrumentTypes.has(source.type) || completedInstrumentTypes.has(source.legacy),
  }))
  const hasAllInstruments = sources.every((source) => source.completed || !source.required)

  const queryClient = useQueryClient()

  const generateMutation = useGenerateCaseStudy()
  const deleteMutation = useDeleteAIReport(studentId)

  const { data: activeTaskId } = useActiveCaseStudy(studentId)
  // Retoma um pedido em andamento quando a página é reaberta.
  const currentTaskId = taskId ?? activeTaskId ?? null
  const { data: taskStatus } = useTaskStatus(currentTaskId)

  const {
    data: savedReports,
    isLoading: isLoadingSavedReports,
    isError: isErrorSavedReports
  } = useStudentAIReports(studentId)

  const { data: aiUsage } = useAIUsage()

  const isProcessing =
    taskStatus?.status === "PENDING" ||
    taskStatus?.status === "STARTED"

  const hasReachedLimit =
    aiUsage ? aiUsage.remaining <= 0 : false

  const hasFailure =
    taskStatus?.status === "FAILURE" ||
    generateMutation.isError

  const hasSuccess =
    taskStatus?.status === "SUCCESS" && currentTaskId !== dismissedTaskId

  const currentUserLink = professionals?.find(
    (professional) => professional.user_id === user?.id
  )
  const canEditReports =
    user?.role === "admin" ||
    student?.psychologist_id === user?.id ||
    Boolean(currentUserLink?.can_generate_ai_report)
  // A mesma regra é conferida no servidor.
  const canDeleteReports =
    canEditReports && (user?.role === "admin" || user?.role === "aee")

  useEffect(() => {
    if (taskStatus?.status === "SUCCESS") {
      queryClient.invalidateQueries({
        queryKey: ["student-ai-reports", studentId]
      })

      queryClient.invalidateQueries({
        queryKey: ["ai-usage"]
      })
    }
  }, [taskStatus?.status, queryClient, studentId])

  async function handleGenerateReport() {
    try {
      setActionError(null)

      const response =
        await generateMutation.mutateAsync(studentId)

      if (response.already_generated) {
        queryClient.invalidateQueries({
          queryKey: ["student-ai-reports", studentId]
        })

        queryClient.invalidateQueries({
          queryKey: ["ai-usage"]
        })

        return
      }

      if (response.task_id) {
        setTaskId(response.task_id)
      }
    } catch (error) {
      const message = getApiErrorMessage(error)

      setActionError(message)
    }
  }

  async function handleDownload(report: SavedAIReport) {
    try {
      setHistoryError(null)
      setDownloadingReportId(report.id)
      const file = await downloadAIReport(report.id)
      const url = URL.createObjectURL(file)
      const link = document.createElement("a")
      link.href = url
      link.download = `estudo-de-caso-${report.student_id}-${report.id}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      setHistoryError(getApiErrorMessage(error))
    } finally {
      setDownloadingReportId(null)
    }
  }

  async function handleDelete(report: SavedAIReport) {
    const date = parseServerDate(report.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
    if (!window.confirm(`Apagar o estudo de caso de ${date} e todas as suas versões? Esta ação não pode ser desfeita.`)) return

    try {
      setHistoryError(null)
      await deleteMutation.mutateAsync(report.id)
      // O aviso de "pronto" pode ser justamente do estudo apagado.
      if (hasSuccess) setDismissedTaskId(currentTaskId)
    } catch (error) {
      setHistoryError(getApiErrorMessage(error))
    }
  }

  return (
    // Espaço no fim para o botão flutuante de feedback não cobrir a lista.
    <div className="space-y-6 pb-16">
      <section className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-blue-600">
              <Sparkles size={20} />

              <span className="text-sm font-semibold">
                Inteligência artificial
              </span>
            </div>

            <h2 className="text-xl font-bold text-blue-950">
              Estudo de caso com IA
            </h2>

            <p className="mt-1 text-sm text-zinc-500">
              Consolide os instrumentais seguindo o modelo da instituição. O documento orienta a elaboração do PAEE e do PEI e deve ser revisado pela equipe.
            </p>
            {hasTool(user, "ai_case_studies") && (
              <Link to="/case-studies/model" className="mt-2 inline-block py-1 text-sm font-medium text-blue-700 hover:underline">
                Ver modelo do estudo de caso
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={
              generateMutation.isPending ||
              isProcessing ||
              hasReachedLimit ||
              isLoadingAssessments ||
              !hasAllInstruments
            }
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {!hasAllInstruments ? (
              "Preencha os instrumentais"
            ) : hasReachedLimit ? (
              "Limite mensal atingido"
            ) : generateMutation.isPending || isProcessing ? (
              <>
                <Loader2
                  size={18}
                  className="animate-spin"
                />
                Gerando...
              </>
            ) : (
              <>
                <Sparkles size={18} />
                Gerar estudo de caso
              </>
            )}
          </button>
        </div>

        {aiUsage && <AIUsageCard usage={aiUsage} />}
      </section>

      <section className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
        <h3 className="font-bold text-blue-950">Fontes do estudo de caso</h3>
        <p className="mt-1 text-sm text-zinc-500">
          São usadas a entrevista e a análise mais recentes e até 5 fichas de observação dos últimos 6 meses. Observações comportamentais, metas, PAEE e PEI não entram como fonte.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {sources.map(({ type, completed, required }) => {
            const tone = completed
              ? { box: "border-emerald-100 bg-emerald-50", text: "text-emerald-700", label: "Preenchido" }
              : required
                ? { box: "border-amber-100 bg-amber-50", text: "text-amber-700", label: "Pendente" }
                : { box: "border-blue-100 bg-slate-50", text: "text-zinc-600", label: "Recomendado" }
            return (
              <div key={type} className={`rounded-xl border p-4 ${tone.box}`}>
                <p className={`text-xs font-bold ${tone.text}`}>{tone.label}</p>
                <p className="mt-1 text-sm font-semibold text-blue-950">{instrumentDefinitions[type].label}</p>
              </div>
            )
          })}
        </div>
        {!hasAllInstruments && !isLoadingAssessments && (
          <p className="mt-4 text-sm text-amber-800">
            Preencha a entrevista com a família e ao menos uma ficha de observação na aba Entrevistas e Avaliações para liberar a geração.
          </p>
        )}
      </section>

      {actionError && (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-red-700">
          <div className="flex items-start gap-3">
            <AlertCircle
              size={22}
              className="mt-0.5 shrink-0"
            />

            <div>
              <h3 className="font-bold">
                Ação não permitida
              </h3>

              <p className="mt-1 text-sm">
                {actionError}
              </p>
            </div>
          </div>
        </div>
      )}

      {hasReachedLimit && (
        <div className="rounded-2xl border border-orange-100 bg-orange-50 p-6 text-orange-700">
          <div className="flex items-center gap-3">
            <AlertCircle size={22} />

            <div>
              <h3 className="font-bold">
                Limite mensal atingido
              </h3>

              <p className="text-sm">
                Você já utilizou todos os relatórios IA disponíveis neste mês.
              </p>
            </div>
          </div>
        </div>
      )}

      {isProcessing && (
        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-6 text-blue-800">
          <div className="flex items-center gap-3">
            <Loader2
              size={22}
              className="animate-spin"
            />

            <div>
              <h3 className="font-bold">
                Relatório em processamento
              </h3>

              <p className="text-sm">
                A IA está analisando os dados do aluno. Isso pode levar até
                alguns minutos. Você pode sair desta página: avisamos pelo sino.
              </p>
            </div>
          </div>
        </div>
      )}

      {hasFailure && !actionError && (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-red-700">
          <div className="flex items-center gap-3">
            <AlertCircle size={22} />

            <div>
              <h3 className="font-bold">
                Erro ao gerar relatório
              </h3>

              <p className="text-sm">
                {taskStatus?.error ||
                  "Não foi possível gerar o relatório."}
              </p>
            </div>
          </div>
        </div>
      )}

      {hasSuccess && (
        <p role="status" className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-sm text-emerald-800">
          Estudo de caso pronto e salvo no histórico abaixo. Revise o conteúdo antes de usar.
        </p>
      )}

      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-bold text-blue-950">
            Estudos gerados
          </h3>

          <p className="text-sm text-zinc-500">
            Organizados por mês. Abra uma pasta e clique em um estudo para ler.
          </p>
        </div>

        {historyError && (
          <p role="alert" className="flex gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="shrink-0" /> {historyError}
          </p>
        )}

        {isLoadingSavedReports && (
          <LoadingSkeleton label="Carregando histórico de relatórios..." />
        )}

        {isErrorSavedReports && (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-sm text-red-600">
            Não foi possível carregar o histórico de relatórios.
          </div>
        )}

        {!isLoadingSavedReports &&
          !isErrorSavedReports &&
          savedReports &&
          savedReports.length > 0 && (
            <ReportHistory
              reports={savedReports}
              canEdit={canEditReports}
              canDelete={canDeleteReports}
              downloadingReportId={downloadingReportId}
              onEdit={setEditingReport}
              onDownload={handleDownload}
              deletingReportId={deleteMutation.isPending ? deleteMutation.variables : null}
              onDelete={handleDelete}
            />
          )}

        {!isLoadingSavedReports &&
          !isErrorSavedReports &&
          savedReports?.length === 0 && (
            <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-blue-100 bg-white p-8 text-center shadow-sm">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <FileText size={28} />
              </div>

              <h4 className="font-bold text-blue-950">
                Nenhum relatório salvo ainda
              </h4>

              <p className="mt-1 max-w-md text-sm text-zinc-500">
                Gere o primeiro estudo de caso para criar o histórico do aluno.
              </p>
            </div>
          )}
      </section>

      {editingReport && (
        <EditAIReportModal
          key={editingReport.id}
          report={editingReport}
          studentId={studentId}
          canUseAI={aiUsage ? !aiUsage.demo_mode : false}
          onClose={() => setEditingReport(null)}
        />
      )}
    </div>
  )
}
