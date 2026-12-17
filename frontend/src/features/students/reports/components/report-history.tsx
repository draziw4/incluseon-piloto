import { useState } from "react"

import { ChevronDown, Download, Folder, FolderOpen, Pencil, Trash2 } from "lucide-react"

import { filterByDay, groupByMonth, parseServerDate, type MonthGroup } from "../report-history"
import type { SavedAIReport } from "../types/saved-ai-report"

const REPORTS_PER_PAGE = 5
const MONTHS_PER_PAGE = 4

type ReportActions = {
  canEdit: boolean
  canDelete: boolean
  downloadingReportId: number | null
  deletingReportId: number | null
  onEdit: (report: SavedAIReport) => void
  onDownload: (report: SavedAIReport) => void
  onDelete: (report: SavedAIReport) => void
}

type Props = ReportActions & {
  reports: SavedAIReport[]
}

export function ReportHistory({ reports, ...actions }: Props) {
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [visibleMonths, setVisibleMonths] = useState(MONTHS_PER_PAGE)
  // Guarda só o que a pessoa abriu ou fechou; sem escolha, vale a pasta mais recente.
  const [toggledMonths, setToggledMonths] = useState<Record<string, boolean>>({})
  const [openReportId, setOpenReportId] = useState<number | null>(null)

  const isFiltering = Boolean(from || to)
  const filtered = filterByDay(reports, from, to)
  const months = groupByMonth(filtered)
  const latestId = groupByMonth(reports)[0]?.items[0].id
  const hiddenMonths = months.length - visibleMonths

  return (
    <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <DateField label="De" value={from} max={to} onChange={setFrom} />
        <DateField label="Até" value={to} min={from} onChange={setTo} />
        {isFiltering && (
          <button
            type="button"
            onClick={() => { setFrom(""); setTo("") }}
            className="min-h-11 rounded-xl px-3 text-sm font-medium text-blue-700 hover:bg-blue-50"
          >
            Limpar datas
          </button>
        )}
        <p role="status" className="min-h-11 content-center text-sm text-zinc-500 sm:ml-auto">
          {isFiltering ? `${filtered.length} de ${countLabel(reports.length)}` : countLabel(reports.length)}
        </p>
      </div>

      {months.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-zinc-600">
          Nenhum estudo de caso nesse período.
        </p>
      ) : (
        <ol className="relative space-y-3 before:absolute before:inset-y-6 before:left-5 before:w-px before:bg-blue-100">
          {months.slice(0, visibleMonths).map((month, index) => {
            const isOpen = toggledMonths[month.key] ?? index === 0
            return (
              <MonthFolder
                key={month.key}
                month={month}
                isOpen={isOpen}
                onToggle={() => setToggledMonths((current) => ({ ...current, [month.key]: !isOpen }))}
                latestId={latestId}
                openReportId={openReportId}
                onToggleReport={(id) => setOpenReportId((current) => (current === id ? null : id))}
                {...actions}
              />
            )
          })}
        </ol>
      )}

      {hiddenMonths > 0 && (
        <button
          type="button"
          onClick={() => setVisibleMonths((current) => current + MONTHS_PER_PAGE)}
          className="mt-4 min-h-11 w-full rounded-xl border border-blue-100 px-4 text-sm font-medium text-blue-700 hover:bg-blue-50"
        >
          Ver meses anteriores ({hiddenMonths})
        </button>
      )}
    </div>
  )
}

function countLabel(count: number) {
  return count === 1 ? "1 estudo" : `${count} estudos`
}

type DateFieldProps = {
  label: string
  value: string
  min?: string
  max?: string
  onChange: (value: string) => void
}

function DateField({ label, value, min, max, onChange }: DateFieldProps) {
  return (
    <label className="min-w-32 flex-1 text-sm font-medium text-zinc-600 sm:flex-none">
      {label}
      <input
        type="date"
        value={value}
        min={min || undefined}
        max={max || undefined}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 block min-h-11 w-full rounded-xl border border-blue-100 bg-white px-3 text-sm text-blue-950 outline-none focus:border-blue-500"
      />
    </label>
  )
}

type MonthFolderProps = ReportActions & {
  month: MonthGroup<SavedAIReport>
  isOpen: boolean
  onToggle: () => void
  latestId: number | undefined
  openReportId: number | null
  onToggleReport: (id: number) => void
}

function MonthFolder({ month, isOpen, onToggle, latestId, openReportId, onToggleReport, ...actions }: MonthFolderProps) {
  const [visibleReports, setVisibleReports] = useState(REPORTS_PER_PAGE)
  const hiddenReports = month.items.length - visibleReports
  const Icon = isOpen ? FolderOpen : Folder

  return (
    <li className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl pr-3 text-left hover:bg-blue-50"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Icon size={20} />
        </span>
        <span className="font-bold text-blue-950">{month.label}</span>
        <span className="ml-auto shrink-0 text-sm text-zinc-500">{countLabel(month.items.length)}</span>
        <ChevronDown size={18} className={`shrink-0 text-zinc-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="mt-1 pl-8 sm:pl-13">
          <ul className="divide-y divide-blue-50">
            {month.items.slice(0, visibleReports).map((report) => (
              <ReportRow
                key={report.id}
                report={report}
                isLatest={report.id === latestId}
                isOpen={report.id === openReportId}
                onToggle={() => onToggleReport(report.id)}
                {...actions}
              />
            ))}
          </ul>
          {hiddenReports > 0 && (
            <button
              type="button"
              onClick={() => setVisibleReports((current) => current + 2 * REPORTS_PER_PAGE)}
              className="mt-1 min-h-11 rounded-xl px-3 text-sm font-medium text-blue-700 hover:bg-blue-50"
            >
              Ver mais ({hiddenReports})
            </button>
          )}
        </div>
      )}
    </li>
  )
}

type ReportRowProps = ReportActions & {
  report: SavedAIReport
  isLatest: boolean
  isOpen: boolean
  onToggle: () => void
}

function ReportRow({
  report,
  isLatest,
  isOpen,
  onToggle,
  canEdit,
  canDelete,
  downloadingReportId,
  deletingReportId,
  onEdit,
  onDownload,
  onDelete,
}: ReportRowProps) {
  const createdAt = parseServerDate(report.created_at)
  const day = createdAt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })
  const time = createdAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  const name = `estudo de ${day}, ${time}`
  const isDownloading = downloadingReportId === report.id

  return (
    <li className="py-1">
      <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50"
        >
          <ChevronDown size={16} className={`shrink-0 text-zinc-400 transition-transform ${isOpen ? "" : "-rotate-90"}`} />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-blue-950">
              {day}, {time}
              {isLatest && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">Mais recente</span>}
            </span>
            <span className="block text-xs text-zinc-500">
              {report.revision > 1 ? `Versão ${report.revision}, editada` : "Versão original"}
            </span>
          </span>
        </button>

        <div className="flex gap-1 pl-7 sm:pl-0">
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit(report)}
              aria-label={`Revisar ${name}`}
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-blue-700 hover:bg-blue-50"
            >
              <Pencil size={16} /> Revisar
            </button>
          )}
          {report.pdf_available && (
            <button
              type="button"
              onClick={() => onDownload(report)}
              disabled={isDownloading}
              aria-label={`Baixar PDF do ${name}`}
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-60"
            >
              <Download size={16} /> {isDownloading ? "Baixando..." : "PDF"}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(report)}
              disabled={deletingReportId !== null}
              aria-label={`Apagar ${name}`}
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              <Trash2 size={16} />
              <span className="hidden sm:inline">{deletingReportId === report.id ? "Apagando..." : "Apagar"}</span>
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="mb-3 mt-1 rounded-xl bg-slate-50 p-4">
          <div className="max-h-[28rem] space-y-4 overflow-y-auto">
            {report.sections.map((section, index) => (
              <section key={index}>
                <h4 className="text-sm font-bold text-blue-950">{section.title}</h4>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">{section.content}</p>
              </section>
            ))}
          </div>
          <p className="mt-4 border-t border-blue-100 pt-3 text-xs text-zinc-500">
            IA: {report.model_used || "não informado"} · Tokens usados: {report.total_tokens ?? "não registrado"}
          </p>
        </div>
      )}
    </li>
  )
}
