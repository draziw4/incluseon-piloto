import { AlertCircle, FilePenLine, Loader2, Plus, Sparkles, Undo2 } from "lucide-react"
import { useState } from "react"

import { getApiErrorMessage } from "@/routes/utils/get-api-error-message"

import { rewriteSection } from "../api/rewrite-section"
import { useUpdateAIReport } from "../hooks/use-update-ai-report"
import { moveItem, withKeys, withoutKeys, type Keyed } from "../section-list"
import type { ReportSection, SavedAIReport } from "../types/saved-ai-report"
import { SectionControls } from "./section-controls"

type Props = {
  report: SavedAIReport
  studentId: string
  canUseAI: boolean
  onClose: () => void
}

const MIN_LENGTH = 100

export function EditAIReportModal({ report, studentId, canUseAI, onClose }: Props) {
  const [sections, setSections] = useState(() => withKeys(report.sections))
  const [isDirty, setIsDirty] = useState(false)
  const [rewritingCount, setRewritingCount] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const mutation = useUpdateAIReport(studentId)

  const length = sections.reduce((total, section) => total + section.content.trim().length, 0)
  const hasAllTitles = sections.every((section) => section.title.trim())
  const isValid = length >= MIN_LENGTH && hasAllTitles

  function change(update: (current: Keyed<ReportSection>[]) => Keyed<ReportSection>[]) {
    setIsDirty(true)
    setSections(update)
  }

  function changeSection(key: string, values: Partial<ReportSection>) {
    change((current) => current.map((section) => (section.key === key ? { ...section, ...values } : section)))
  }

  function handleRemove(section: Keyed<ReportSection>) {
    if (section.content.trim() && !window.confirm(`Remover a seção "${section.title}"?`)) return
    change((current) => current.filter((item) => item.key !== section.key))
  }

  function handleClose() {
    if (isDirty && !window.confirm("Fechar sem salvar? As alterações serão perdidas.")) return
    onClose()
  }

  async function handleSave() {
    if (!isValid) return

    try {
      setActionError(null)
      await mutation.mutateAsync({
        reportId: report.id,
        sections: withoutKeys<ReportSection>(sections),
        expectedRevision: report.revision
      })
      onClose()
    } catch (error) {
      setActionError(getApiErrorMessage(error))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-3 py-5">
      <div role="dialog" aria-modal="true" aria-labelledby="edit-report-title" className="flex max-h-[94vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-blue-100 p-5">
          <div className="flex items-start gap-3">
            <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 sm:flex"><FilePenLine size={21} /></div>
            <div>
              <h2 id="edit-report-title" className="text-xl font-bold text-blue-950">Revisar estudo de caso</h2>
              <p className="mt-1 text-sm text-zinc-500">Ao salvar, o texto atual vira histórico e esta passa a ser a versão {report.revision + 1}.</p>
            </div>
          </div>
          <button type="button" onClick={handleClose} className="rounded-xl px-3 py-2 text-sm text-zinc-500 hover:bg-zinc-100">Fechar</button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4 sm:p-5">
          {sections.map((section, index) => (
            <SectionEditor
              key={section.key}
              section={section}
              index={index}
              total={sections.length}
              reportId={report.id}
              canUseAI={canUseAI}
              onChange={(values) => changeSection(section.key, values)}
              onMove={(offset) => change((current) => moveItem(current, index, offset))}
              onRemove={() => handleRemove(section)}
              onRewriting={(active) => setRewritingCount((count) => count + (active ? 1 : -1))}
            />
          ))}
          <button
            type="button"
            onClick={() => change((current) => [...current, ...withKeys([{ title: "", content: "" }])])}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
          >
            <Plus size={16} /> Adicionar seção
          </button>
        </div>

        <div className="border-t border-blue-100 p-4 sm:p-5">
          {actionError && (
            <div role="alert" className="mb-4 flex gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"><AlertCircle size={18} className="shrink-0" />{actionError}</div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {!isValid && (
              <p className="mr-auto text-sm text-red-600">
                {hasAllTitles ? `Escreva ao menos ${MIN_LENGTH} caracteres.` : "Dê um título a cada seção."}
              </p>
            )}
            <button type="button" onClick={handleClose} className="rounded-xl border border-zinc-200 px-5 py-3 text-sm font-medium text-zinc-600 hover:bg-zinc-50">Cancelar</button>
            <button type="button" onClick={handleSave} disabled={!isValid || mutation.isPending || rewritingCount > 0} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {mutation.isPending ? "Salvando..." : "Salvar nova versão"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

type SectionEditorProps = {
  section: Keyed<ReportSection>
  index: number
  total: number
  reportId: number
  canUseAI: boolean
  onChange: (values: Partial<ReportSection>) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
  onRewriting: (active: boolean) => void
}

function SectionEditor({ section, index, total, reportId, canUseAI, onChange, onMove, onRemove, onRewriting }: SectionEditorProps) {
  const [isAsking, setIsAsking] = useState(false)
  const [instruction, setInstruction] = useState("")
  const [isRewriting, setIsRewriting] = useState(false)
  const [previousContent, setPreviousContent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const label = section.title.trim() || `seção ${index + 1}`

  async function handleRewrite() {
    setError(null)
    setIsRewriting(true)
    onRewriting(true)
    try {
      const content = await rewriteSection({ reportId, title: section.title.trim(), content: section.content, instruction: instruction.trim() })
      setPreviousContent(section.content)
      onChange({ content })
      setIsAsking(false)
      setInstruction("")
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsRewriting(false)
      onRewriting(false)
    }
  }

  return (
    <section className="rounded-2xl border border-blue-100 bg-white p-4">
      <div className="flex flex-col-reverse items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
        <input
          value={section.title}
          onChange={(event) => onChange({ title: event.target.value })}
          maxLength={200}
          placeholder="Título da seção"
          aria-label={`Título da seção ${index + 1}`}
          className="w-full min-w-0 flex-1 rounded-xl border border-transparent px-2 py-2 font-bold text-blue-950 outline-none hover:border-blue-100 focus:border-blue-500"
        />
        <SectionControls label={label} index={index} total={total} onMove={onMove} onRemove={onRemove} />
      </div>

      <textarea
        value={section.content}
        onChange={(event) => onChange({ content: event.target.value })}
        readOnly={isRewriting}
        maxLength={30000}
        aria-label={`Texto de ${label}`}
        className="mt-2 field-sizing-content max-h-96 min-h-32 w-full resize-y rounded-xl border border-blue-100 p-3 text-sm leading-6 outline-none read-only:bg-zinc-50 read-only:text-zinc-500 focus:border-blue-500"
      />

      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}

      {canUseAI && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!isAsking && (
            <button type="button" onClick={() => setIsAsking(true)} disabled={!section.title.trim()} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50">
              <Sparkles size={16} /> Refazer com IA
            </button>
          )}
          {previousContent !== null && !isAsking && (
            <button
              type="button"
              onClick={() => { onChange({ content: previousContent }); setPreviousContent(null) }}
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
            >
              <Undo2 size={16} /> Voltar ao texto anterior
            </button>
          )}
          {isAsking && (
            <div className="flex w-full flex-col gap-2 rounded-xl bg-blue-50 p-3 sm:flex-row">
              <input
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter" && !isRewriting) handleRewrite() }}
                maxLength={1000}
                autoFocus
                disabled={isRewriting}
                placeholder="O que mudar? Ex.: deixe mais curto"
                aria-label={`O que a IA deve mudar em ${label}`}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-blue-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
              />
              <button type="button" onClick={handleRewrite} disabled={isRewriting} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-70">
                {isRewriting ? <><Loader2 size={16} className="animate-spin" /> Reescrevendo...</> : "Refazer"}
              </button>
              <button type="button" onClick={() => setIsAsking(false)} disabled={isRewriting} className="min-h-11 rounded-xl px-3 text-sm text-zinc-600 hover:bg-white disabled:opacity-50">Cancelar</button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
