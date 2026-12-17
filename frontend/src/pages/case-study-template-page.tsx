import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, CheckCircle2, Info, Plus, RotateCcw } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router-dom"

import { LoadingSkeleton } from "@/components/loading-skeleton"
import { useAuth } from "@/features/auth/hooks/use-auth"
import { getCaseStudyTemplate, restoreCaseStudyTemplate, updateCaseStudyTemplate } from "@/features/students/reports/api/case-study-template"
import { SectionControls } from "@/features/students/reports/components/section-controls"
import { moveItem, withKeys, withoutKeys, type Keyed } from "@/features/students/reports/section-list"
import type { CaseStudyTemplate, TemplateSection } from "@/features/students/reports/types/case-study-template"
import { getApiErrorMessage } from "@/routes/utils/get-api-error-message"

const queryKey = ["case-study-template"]
const fieldClass = "mt-1 w-full rounded-xl border border-blue-100 px-3 py-2 text-sm leading-6 outline-none focus:border-blue-500 read-only:bg-slate-50"

export function CaseStudyTemplatePage() {
  const { user } = useAuth()
  const { data, isLoading, isError } = useQuery({ queryKey, queryFn: getCaseStudyTemplate })

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-20">
      <div>
        <Link to="/case-studies" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-blue-700 hover:underline">
          <ArrowLeft size={16} /> Estudos de caso
        </Link>
        <h1 className="text-2xl font-bold text-blue-950">Modelo do estudo de caso</h1>
        <p className="mt-1 max-w-2xl text-sm text-zinc-600">
          A IA segue estas seções, nesta ordem, com o tom e o nível de detalhe dos exemplos. As informações vêm sempre dos instrumentais de cada aluno.
        </p>
      </div>

      {isLoading && <LoadingSkeleton label="Carregando modelo..." />}
      {isError && <p className="rounded-2xl border border-red-100 bg-red-50 p-5 text-sm text-red-700">Não foi possível carregar o modelo. Atualize a página.</p>}
      {data && <TemplateEditor key={data.updated_at ?? "default"} template={data} canEdit={user?.role === "admin"} />}
    </div>
  )
}

function TemplateEditor({ template, canEdit }: { template: CaseStudyTemplate; canEdit: boolean }) {
  const queryClient = useQueryClient()
  const [sections, setSections] = useState(() => withKeys(template.sections))
  const [allowExtra, setAllowExtra] = useState(template.allow_extra_sections)
  const store = (saved: CaseStudyTemplate) => queryClient.setQueryData(queryKey, saved)
  const saveMutation = useMutation({ mutationFn: updateCaseStudyTemplate, onSuccess: store })
  const restoreMutation = useMutation({ mutationFn: restoreCaseStudyTemplate, onSuccess: store })

  const titles = sections.map((section) => section.title.trim().toLowerCase())
  const problem = titles.some((title) => !title)
    ? "Dê um título a cada seção."
    : new Set(titles).size !== titles.length
      ? "Cada seção precisa de um título diferente."
      : null
  const isDirty =
    allowExtra !== template.allow_extra_sections ||
    JSON.stringify(withoutKeys<TemplateSection>(sections)) !== JSON.stringify(template.sections)
  const isSaving = saveMutation.isPending || restoreMutation.isPending
  const error = saveMutation.error ?? restoreMutation.error

  function changeSection(key: string, values: Partial<TemplateSection>) {
    setSections((current) => current.map((section) => (section.key === key ? { ...section, ...values } : section)))
  }

  function handleRemove(section: Keyed<TemplateSection>) {
    if ((section.guidance || section.example) && !window.confirm(`Remover a seção "${section.title}" do modelo?`)) return
    setSections((current) => current.filter((item) => item.key !== section.key))
  }

  function handleRestore() {
    if (window.confirm("Voltar ao modelo padrão da PNEEI? As seções e os exemplos atuais serão apagados.")) restoreMutation.mutate()
  }

  return (
    <div className="space-y-5">
      {template.demo_mode && (
        <p className="flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Info size={18} className="mt-0.5 shrink-0" />
          Este ambiente está no modo demonstrativo: os estudos são montados sem IA e ainda não usam este modelo.
        </p>
      )}
      {!canEdit && <p className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">Só o administrador pode alterar o modelo.</p>}
      {canEdit && (
        <p className="flex gap-2 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
          <Info size={18} className="mt-0.5 shrink-0" />
          Os exemplos são enviados para a IA. Use trechos fictícios ou sem nome, escola, laudo ou outro dado que identifique alguém.
        </p>
      )}

      {sections.map((section, index) => (
        <section key={section.key} className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col-reverse items-end gap-2 sm:flex-row">
            <label className="w-full min-w-0 flex-1 text-sm font-medium text-zinc-700">
              Título
              <input value={section.title} readOnly={!canEdit} maxLength={200} onChange={(event) => changeSection(section.key, { title: event.target.value })} className={`${fieldClass} font-bold text-blue-950`} />
            </label>
            {canEdit && (
              <SectionControls
                label={section.title.trim() || `seção ${index + 1}`}
                index={index}
                total={sections.length}
                onMove={(offset) => setSections((current) => moveItem(current, index, offset))}
                onRemove={() => handleRemove(section)}
              />
            )}
          </div>
          <label className="mt-4 block text-sm font-medium text-zinc-700">
            O que escrever
            <textarea value={section.guidance} readOnly={!canEdit} maxLength={2000} onChange={(event) => changeSection(section.key, { guidance: event.target.value })} className={`${fieldClass} field-sizing-content min-h-20`} />
          </label>
          {(canEdit || section.example) && (
            <label className="mt-4 block text-sm font-medium text-zinc-700">
              Trecho de exemplo (opcional)
              <textarea
                value={section.example}
                readOnly={!canEdit}
                maxLength={6000}
                placeholder="Cole aqui como esta seção ficaria no seu estudo de caso modelo."
                onChange={(event) => changeSection(section.key, { example: event.target.value })}
                className={`${fieldClass} field-sizing-content max-h-96 min-h-24`}
              />
            </label>
          )}
        </section>
      ))}

      {canEdit && sections.length < 15 && (
        <button
          type="button"
          onClick={() => setSections((current) => [...current, ...withKeys([{ title: "", guidance: "", example: "" }])])}
          className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
        >
          <Plus size={16} /> Adicionar seção
        </button>
      )}

      <label className="flex min-h-11 items-center gap-3 rounded-2xl border border-blue-100 bg-white p-4 text-sm text-zinc-700">
        <input type="checkbox" checked={allowExtra} disabled={!canEdit} onChange={(event) => setAllowExtra(event.target.checked)} className="h-5 w-5 shrink-0 accent-blue-600" />
        A IA pode acrescentar até 2 seções novas quando houver informação que não caiba nas demais
      </label>

      {canEdit && (
        <div className="sticky bottom-20 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
          <p role="status" className={`mr-auto text-sm ${error || problem ? "text-red-600" : "text-zinc-500"}`}>
            {error ? getApiErrorMessage(error) : problem ?? (isDirty ? "Há alterações não salvas." : saveMutation.isSuccess ? <span className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={16} /> Modelo salvo.</span> : "")}
          </p>
          {template.updated_at && (
            <button type="button" onClick={handleRestore} disabled={isSaving} className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-200 px-4 text-sm font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50">
              <RotateCcw size={16} /> Voltar ao padrão
            </button>
          )}
          <button
            type="button"
            onClick={() => saveMutation.mutate({ sections: withoutKeys<TemplateSection>(sections), allow_extra_sections: allowExtra })}
            disabled={!isDirty || Boolean(problem) || isSaving}
            className="min-h-11 rounded-xl bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saveMutation.isPending ? "Salvando..." : "Salvar modelo"}
          </button>
        </div>
      )}
    </div>
  )
}
