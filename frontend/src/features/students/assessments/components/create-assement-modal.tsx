import { useEffect, useState } from "react"
import { useFieldArray, useForm, useWatch, type Control } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { AlertCircle, ClipboardList, Info, Plus, Trash2 } from "lucide-react"

import { api } from "@/api/client"
import { getApiErrorMessage } from "@/routes/utils/get-api-error-message"

import type { Assessment } from "../types/assessment"
import {
  buildPlanPrefill,
  caseStudyTypes,
  getInstrumentDefinition,
  instrumentDefinitions,
  sanitizeAnswers,
  shouldShowField,
  type CreatableType,
  type InstrumentAnswer,
  type InstrumentField,
  type InstrumentType,
} from "../instrument-definitions"
import {
  createAssessmentSchema,
  type CreateAssessmentData,
  type CreateAssessmentFormData,
} from "../schemas/create-assessment-schema"
import { useCreateAssessment } from "../hooks/use-create-assessment"

type Props = {
  studentId: string
  open: boolean
  onClose: () => void
  assessment?: Assessment | null
  /** Modelos que podem ser criados a partir desta tela. */
  types?: readonly CreatableType[]
  /** Registros do aluno, usados para pré-preencher o PAEE. */
  records?: Assessment[]
}

const emptyForm: CreateAssessmentFormData = {
  title: "",
  assessment_type: "" as InstrumentType,
  assessment_data: {},
}

export function CreateAssessmentModal({
  studentId,
  open,
  onClose,
  assessment,
  types = caseStudyTypes,
  records = [],
}: Props) {
  const mutation = useCreateAssessment(studentId)
  const queryClient = useQueryClient()
  const [actionError, setActionError] = useState<string | null>(null)

  const updateMutation = useMutation({
    mutationFn: (data: CreateAssessmentData) =>
      api.patch(`/assessments/student/${studentId}/${assessment?.id}`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assessments", studentId] }),
  })

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isDirty },
  } = useForm<CreateAssessmentFormData, unknown, CreateAssessmentData>({
    resolver: zodResolver(createAssessmentSchema),
    defaultValues: emptyForm,
  })

  const selectedType = useWatch({ control, name: "assessment_type" })
  const answers = useWatch({ control, name: "assessment_data" }) ?? {}
  const definition = getInstrumentDefinition(selectedType)
  const [prefilled, setPrefilled] = useState(false)

  useEffect(() => {
    if (!open) return

    if (assessment && getInstrumentDefinition(assessment.assessment_type)) {
      reset({
        title: assessment.title,
        assessment_type: assessment.assessment_type as InstrumentType,
        assessment_data: assessment.assessment_data as Record<string, InstrumentAnswer>,
      })
      return
    }

    reset(emptyForm)
  }, [open, assessment, reset])

  function handleTypeChange(nextType: InstrumentType) {
    setValue("assessment_type", nextType, { shouldValidate: true })
    const prefill = nextType ? buildPlanPrefill(nextType, records) : {}
    setPrefilled(Object.keys(prefill).length > 0)
    setValue("assessment_data", prefill)
    setValue("title", nextType ? instrumentDefinitions[nextType].defaultTitle : "", { shouldValidate: Boolean(nextType) })
  }

  async function onSubmit(data: CreateAssessmentData) {
    try {
      setActionError(null)

      const payload = {
        ...data,
        assessment_data: sanitizeAnswers(instrumentDefinitions[data.assessment_type], data.assessment_data),
      }

      if (assessment) await updateMutation.mutateAsync(payload)
      else await mutation.mutateAsync({ studentId, data: payload })

      reset(emptyForm)
      onClose()
    } catch (error) {
      setActionError(getApiErrorMessage(error))
    }
  }

  function handleClose() {
    if (isDirty && !window.confirm("Fechar sem salvar? As respostas não salvas serão perdidas.")) return
    onClose()
  }

  if (!open) return null

  const isSaving = mutation.isPending || updateMutation.isPending

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-3 py-5">
      <div className="max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-blue-100 bg-white px-6 py-5">
          <div>
            <h2 className="text-2xl font-bold text-blue-950">
              {assessment ? "Editar registro" : "Novo registro"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Selecione o tipo para exibir somente o formulário correspondente.
            </p>
          </div>

          <button type="button" onClick={handleClose} className="rounded-xl px-3 py-2 text-sm text-zinc-500 hover:bg-zinc-100">
            Fechar
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 p-6">
          {actionError && (
            <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <p>{actionError}</p>
            </div>
          )}

          <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
            <label className="mb-2 block text-sm font-semibold text-blue-950" htmlFor="instrument-type">
              Modelo
            </label>
            <select
              id="instrument-type"
              value={selectedType ?? ""}
              disabled={Boolean(assessment)}
              onChange={(event) => handleTypeChange(event.target.value as InstrumentType)}
              className="w-full rounded-xl border border-blue-200 bg-white px-4 py-3 outline-none focus:border-blue-500 disabled:bg-zinc-100"
            >
              <option value="">Selecione</option>
              {(assessment ? [assessment.assessment_type as InstrumentType] : types).map((type) => (
                <option key={type} value={type}>{instrumentDefinitions[type].label}</option>
              ))}
            </select>
            {errors.assessment_type && <p className="mt-1 text-sm text-red-500">{errors.assessment_type.message}</p>}
            {definition && <p className="mt-2 text-sm text-blue-800">{definition.description}</p>}
            {prefilled && !assessment && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-white p-3 text-sm text-blue-800">
                <Info size={16} className="mt-0.5 shrink-0" />
                Barreiras e apoios foram trazidos da análise mais recente do Estudo de Caso. Revise antes de salvar.
              </p>
            )}
          </section>

          {definition && (
            <>
              <div>
                <label className="mb-1 block text-sm font-medium text-zinc-700" htmlFor="instrument-title">Título do registro</label>
                <input
                  id="instrument-title"
                  {...register("title")}
                  className="w-full rounded-xl border border-blue-100 px-4 py-3 outline-none focus:border-blue-500"
                />
                {errors.title && <p className="mt-1 text-sm text-red-500">{errors.title.message}</p>}
              </div>

              {definition.sections.map((section) => (
                <section key={section.title} className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
                  <div className="mb-5 flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <ClipboardList size={18} />
                    </div>
                    <div>
                      <h3 className="font-bold text-blue-950">{section.title}</h3>
                      {section.description && <p className="mt-1 text-sm text-zinc-500">{section.description}</p>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {section.fields.map((field) =>
                      shouldShowField(field, answers) ? (
                        <InstrumentInput key={`${selectedType}-${field.name}`} field={field} register={register} control={control} />
                      ) : null,
                    )}
                  </div>
                </section>
              ))}
            </>
          )}

          <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-blue-100 bg-white py-4">
            {definition && Object.keys(errors).length > 0 && (
              <p role="alert" className="mr-auto text-sm text-red-600">
                {errors.title ? "Revise o título do registro." : "Preencha ao menos uma resposta para salvar."}
              </p>
            )}
            <button type="button" onClick={handleClose} className="rounded-xl border border-zinc-200 px-5 py-3 text-sm font-medium text-zinc-600 hover:bg-zinc-50">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!definition || isSaving}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

type InstrumentInputProps = {
  field: InstrumentField
  register: ReturnType<typeof useForm<CreateAssessmentFormData>>["register"]
  control: Control<CreateAssessmentFormData, unknown, CreateAssessmentData>
}

function InstrumentInput({ field, register, control }: InstrumentInputProps) {
  const fieldName = `assessment_data.${field.name}` as const
  const fieldId = `instrument-${field.name}`

  if (field.type === "rows") return <InstrumentRows field={field} register={register} control={control} />

  // Grupos de opções usam fieldset/legend para que o leitor de tela anuncie a pergunta.
  if (field.type === "radio" || field.type === "checkbox-group") {
    const inputType = field.type === "radio" ? "radio" : "checkbox"
    return (
      <fieldset className="md:col-span-2">
        <legend className="mb-1 text-sm font-medium text-zinc-700">{field.label}</legend>
        <div className="flex flex-wrap gap-2">
          {field.options?.map((option) => (
            <label
              key={option.value}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-blue-100 px-3 py-2 text-sm text-zinc-700 hover:bg-blue-50 has-checked:border-blue-500 has-checked:bg-blue-50 has-checked:text-blue-900 has-focus-visible:ring-2 has-focus-visible:ring-blue-500"
            >
              <input type={inputType} value={option.value} {...register(fieldName)} className="h-4 w-4 accent-blue-600" />
              {option.label}
            </label>
          ))}
        </div>
        {field.helpText && <p className="mt-1 text-xs text-zinc-500">{field.helpText}</p>}
      </fieldset>
    )
  }

  return (
    <div className={field.type === "textarea" ? "md:col-span-2" : undefined}>
      <label htmlFor={fieldId} className="mb-1 block text-sm font-medium text-zinc-700">{field.label}</label>

      {field.type === "textarea" && (
        <textarea
          {...register(fieldName)}
          id={fieldId}
          className="min-h-28 w-full rounded-xl border border-blue-100 px-4 py-3 outline-none focus:border-blue-500"
          placeholder={field.placeholder}
        />
      )}

      {["text", "date", "number"].includes(field.type) && (
        <input
          {...register(fieldName)}
          id={fieldId}
          type={field.type}
          min={field.type === "number" ? 0 : undefined}
          className="w-full rounded-xl border border-blue-100 px-4 py-3 outline-none focus:border-blue-500"
          placeholder={field.placeholder}
        />
      )}

      {field.type === "select" && (
        <select {...register(fieldName)} id={fieldId} className="w-full rounded-xl border border-blue-100 px-4 py-3 outline-none focus:border-blue-500">
          <option value="">Selecione</option>
          {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      )}

      {field.helpText && <p className="mt-1 text-xs text-zinc-500">{field.helpText}</p>}
    </div>
  )
}

function InstrumentRows({ field, register, control }: InstrumentInputProps) {
  const name = `assessment_data.${field.name}` as const
  const { fields: rows, append, remove } = useFieldArray({ control, name: name as never })
  const columns = field.columns ?? []

  return (
    <fieldset className="space-y-3 md:col-span-2">
      <legend className="mb-1 text-sm font-medium text-zinc-700">{field.label}</legend>

      {rows.map((row, index) => (
        <div key={row.id} className="rounded-xl border border-blue-100 bg-slate-50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-blue-950">Item {index + 1}</span>
            <button
              type="button"
              onClick={() => remove(index)}
              aria-label={`Remover item ${index + 1} de ${field.label}`}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
            >
              <Trash2 size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {columns.map((column) => {
              const cellName = `${name}.${index}.${column.name}` as `assessment_data.${string}`
              const cellId = `instrument-${field.name}-${index}-${column.name}`
              return (
                <div key={column.name} className={column.type === "select" ? "md:col-span-2" : undefined}>
                  <label htmlFor={cellId} className="mb-1 block text-sm text-zinc-600">{column.label}</label>
                  {column.type === "select" ? (
                    <select {...register(cellName)} id={cellId} className="w-full rounded-xl border border-blue-100 bg-white px-4 py-3 outline-none focus:border-blue-500">
                      <option value="">Selecione</option>
                      {column.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  ) : (
                    <textarea {...register(cellName)} id={cellId} className="min-h-24 w-full rounded-xl border border-blue-100 bg-white px-4 py-3 outline-none focus:border-blue-500" />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => append(Object.fromEntries(columns.map((column) => [column.name, ""])) as never)}
        className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-blue-300 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
      >
        <Plus size={16} />
        {field.addLabel ?? "Adicionar item"}
      </button>
      {field.helpText && <p className="text-xs text-zinc-500">{field.helpText}</p>}
    </fieldset>
  )
}
