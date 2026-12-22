import { Brain, CalendarClock, CalendarDays, Download, Pencil, Trash2 } from "lucide-react"

import type { Assessment } from "../types/assessment"
import {
  formatInstrumentAnswer,
  formatIsoDate,
  getInstrumentDefinition,
  getPlanReviewDate,
  hasAnswer,
  isInstrumentRows,
  isLegacyType,
  isPlanType,
  optionLabel,
  rowHasContent,
  type InstrumentField,
} from "../instrument-definitions"
import { parseServerDate } from "@/utils/server-date"

type Props = {
  assessment: Assessment
  canManage?: boolean
  onEdit: () => void
  onDelete: () => void
  onDownload: () => void
}

export function AssessmentCard({ assessment, canManage = true, onEdit, onDelete, onDownload }: Props) {
  const definition = getInstrumentDefinition(assessment.assessment_type)
  const isLegacy = isLegacyType(assessment.assessment_type)
  const answeredFields = definition?.sections
    .flatMap((section) => section.fields)
    .filter((field) => hasAnswer(assessment.assessment_data[field.name])) ?? []
  const recordDate = getRecordDate(assessment)
  const reviewDate = assessment.assessment_type === "aee_plan"
    ? getPlanReviewDate(assessment.assessment_data, assessment.created_at)
    : null
  const isReviewLate = reviewDate !== null && reviewDate < new Date().toLocaleDateString("sv-SE")

  return (
    <article className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-blue-600">
            <Brain size={18} />

            <span className="text-sm font-semibold">
              {isPlanType(assessment.assessment_type) ? "Documento pedagógico" : "Instrumental do estudo de caso"}
            </span>
            {isLegacy && (
              <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600">Modelo anterior</span>
            )}
          </div>

          <h3 className="text-lg font-bold text-blue-950">
            {assessment.title}
          </h3>

          <p className="mt-1 text-sm text-zinc-500">
            {formatAssessmentType(assessment.assessment_type)}
          </p>
          {reviewDate && (
            <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${isReviewLate ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}>
              <CalendarClock size={14} />
              {isReviewLate ? "Revisão vencida em" : "Próxima revisão em"} {formatIsoDate(reviewDate)}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
          <CalendarDays size={14} />
          {recordDate}
        </div>
          {definition && !isLegacy && (
            <button type="button" onClick={onDownload} aria-label="Baixar PDF" className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"><Download size={16} /></button>
          )}
          {definition && canManage && (
            <button type="button" onClick={onEdit} aria-label="Editar registro" className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"><Pencil size={16} /></button>
          )}
          {canManage && (
            <button type="button" onClick={onDelete} aria-label="Excluir registro" className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={16} /></button>
          )}
        </div>
      </div>

      {answeredFields.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-blue-700">
            {answeredFields.length === 1 ? "Ver 1 resposta registrada" : `Ver ${answeredFields.length} respostas registradas`}
          </summary>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {answeredFields.map((field) => (
              <AssessmentInfo key={field.name} field={field} answer={assessment.assessment_data[field.name]} />
            ))}
          </div>
        </details>
      ) : (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          Registro legado sem respostas compatíveis com o novo instrumental.
        </p>
      )}
    </article>
  )
}

function AssessmentInfo({ field, answer }: { field: InstrumentField; answer: unknown }) {
  const rows = isInstrumentRows(answer) ? answer.filter(rowHasContent) : null

  return (
    <div className={`rounded-xl bg-slate-50 p-4 ${rows ? "md:col-span-2" : ""}`}>
      <p className="text-xs font-semibold text-blue-600">{field.label}</p>

      {rows ? (
        <ol className="mt-2 space-y-3">
          {rows.map((row, index) => (
            <li key={index} className="rounded-lg bg-white p-3 text-sm text-zinc-700">
              {field.columns?.filter((column) => row[column.name]?.trim()).map((column) => (
                <p key={column.name} className="whitespace-pre-line leading-relaxed">
                  <span className="font-medium text-zinc-900">{column.label}:</span> {optionLabel(column.options, row[column.name])}
                </p>
              ))}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-700">
          {formatInstrumentAnswer(field, answer)}
        </p>
      )}
    </div>
  )
}

/** Data informada no registro (entrevista, observação...) ou a de criação. */
function getRecordDate(assessment: Assessment) {
  const data = assessment.assessment_data
  const informed = [data.observation_date, data.interview_date, data.analysis_date, data.plan_date]
    .find((value): value is string => typeof value === "string" && value.length > 0)
  return informed ? formatIsoDate(informed) : parseServerDate(assessment.created_at).toLocaleDateString("pt-BR")
}

function formatAssessmentType(type: string) {
  return getInstrumentDefinition(type)?.label || `Registro legado (${type})`
}
