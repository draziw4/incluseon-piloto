import { useState } from "react"

import { ChevronDown, History } from "lucide-react"

import { parseServerDate } from "@/utils/server-date"

import { useAIReportRevisions } from "../hooks/use-ai-report-revisions"
import type { SavedAIReport } from "../types/saved-ai-report"
import { ReportSections } from "./report-sections"

export function ReportRevisions({ report }: { report: SavedAIReport }) {
  const [isOpen, setIsOpen] = useState(false)
  const [openRevision, setOpenRevision] = useState<number | null>(null)
  const { data: revisions, isLoading, isError } = useAIReportRevisions(report.id, report.revision, isOpen)

  return (
    <div className="mt-3 border-t border-blue-100 pt-1">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
        className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
      >
        <History size={16} /> {isOpen ? "Ocultar versões anteriores" : `Ver versões anteriores (${report.revision - 1})`}
      </button>

      {isOpen && isLoading && <p className="px-2 py-2 text-sm text-zinc-500">Carregando versões...</p>}
      {isOpen && isError && (
        <p role="alert" className="px-2 py-2 text-sm text-red-700">Não foi possível carregar as versões anteriores.</p>
      )}
      {isOpen && revisions && (
        <ul className="divide-y divide-blue-100">
          {revisions.map((item) => {
            const isRevisionOpen = item.revision === openRevision
            const savedAt = parseServerDate(item.saved_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
            const origin = item.revision === 1
              ? "Texto original"
              : `Editada por ${item.author_name ?? "profissional não identificado"}`
            return (
              <li key={item.revision}>
                <button
                  type="button"
                  onClick={() => setOpenRevision(isRevisionOpen ? null : item.revision)}
                  aria-expanded={isRevisionOpen}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-blue-50"
                >
                  <ChevronDown size={16} className={`shrink-0 text-zinc-400 transition-transform ${isRevisionOpen ? "" : "-rotate-90"}`} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-blue-950">Versão {item.revision}</span>
                    <span className="block text-xs text-zinc-500">{origin}, {savedAt}</span>
                  </span>
                </button>
                {isRevisionOpen && (
                  <div className="mb-3 rounded-xl border border-blue-100 bg-white p-4">
                    <ReportSections sections={item.sections} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
