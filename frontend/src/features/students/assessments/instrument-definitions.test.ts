import { describe, expect, it } from "vitest"

import {
  buildPlanPrefill,
  caseStudyTypes,
  creatableTypes,
  formatInstrumentAnswer,
  getInstrumentDefinition,
  getPlanReviewDate,
  hasAnswer,
  instrumentDefinitions,
  instrumentTypes,
  isPlanType,
  sanitizeAnswers,
} from "./instrument-definitions"
import { createAssessmentSchema } from "./schemas/create-assessment-schema"

describe("definições dos instrumentais", () => {
  it("todo tipo conhecido tem uma definição", () => {
    for (const type of instrumentTypes) expect(getInstrumentDefinition(type)?.type).toBe(type)
    expect(getInstrumentDefinition("pei")).toBeNull()
  })

  it("separa os instrumentais do estudo de caso dos documentos PAEE e PEI", () => {
    expect(creatableTypes.filter(isPlanType)).toEqual(["aee_plan", "individual_education_plan"])
    expect(caseStudyTypes.some(isPlanType)).toBe(false)
  })
})

describe("respostas", () => {
  it("ignora linhas vazias", () => {
    expect(hasAnswer([{ type: "", situation: "  " }])).toBe(false)
    expect(hasAnswer([{ type: "", situation: "Escada" }])).toBe(true)
  })

  it("envia só campos preenchidos, visíveis e linhas com conteúdo", () => {
    const answers = {
      support_services: [],
      barriers: [{ type: "atitudinal", situation: "Baixa expectativa", implication: "" }, { type: "", situation: "", implication: "" }],
      campo_desconhecido: "x",
    }
    expect(sanitizeAnswers(instrumentDefinitions.school_context_analysis, answers)).toEqual({
      barriers: [{ type: "atitudinal", situation: "Baixa expectativa", implication: "" }],
    })
  })

  it("descarta a resposta de um campo condicional que ficou oculto", () => {
    expect(
      sanitizeAnswers(instrumentDefinitions.individual_education_plan, {
        family_participated: "nao",
        family_participation_details: "Texto antigo",
      }),
    ).toEqual({ family_participated: "nao" })
  })

  it("mostra o rótulo das opções e as datas no formato brasileiro", () => {
    const fields = instrumentDefinitions.pedagogical_observation.sections.flatMap((section) => section.fields)
    const field = (name: string) => fields.find((item) => item.name === name)!
    expect(formatInstrumentAnswer(field("interacts_with_peers"), "apoio_esporadico")).toBe("Com apoio esporádico")
    expect(formatInstrumentAnswer(field("observation_date"), "2026-12-01")).toBe("01/12/2026")
  })

  it("aceita perguntas de marcar deixadas sem resposta", () => {
    const result = createAssessmentSchema.safeParse({
      title: "Ficha",
      assessment_type: "pedagogical_observation",
      assessment_data: { observed_context: false, interacts_with_peers: null, interests: "Música" },
    })
    expect(result.data?.assessment_data).toEqual({ interests: "Música" })
  })

  it("o formulário exige ao menos uma resposta", () => {
    const base = { title: "PAEE", assessment_type: "aee_plan" }
    expect(createAssessmentSchema.safeParse({ ...base, assessment_data: { barriers: [{ type: "" }] } }).success).toBe(false)
    expect(createAssessmentSchema.safeParse({ ...base, assessment_data: { objectives: "Ampliar" } }).success).toBe(true)
  })
})

describe("PAEE", () => {
  it("considera revisão em 6 meses quando a data não é informada", () => {
    expect(getPlanReviewDate({ plan_date: "2026-03-30" }, "2026-04-02T10:00:00")).toBe("2026-09-30")
    expect(getPlanReviewDate({}, "2026-08-31T10:00:00")).toBe("2027-02-28")
    expect(getPlanReviewDate({ plan_date: "2026-03-30", review_date: "2026-06-01" }, "2026-04-02")).toBe("2026-06-01")
  })

  it("traz barreiras e apoios da análise mais recente", () => {
    const barriers = [{ type: "transporte", situation: "Faltas do ônibus", implication: "" }]
    const records = [
      { assessment_type: "school_context_analysis", assessment_data: { barriers, support_services: ["profissional_apoio"] } },
      { assessment_type: "school_context_analysis", assessment_data: { support_justification: "Antiga" } },
    ]
    expect(buildPlanPrefill("aee_plan", records)).toEqual({ barriers, support_services: ["profissional_apoio"] })
    expect(buildPlanPrefill("individual_education_plan", records)).toEqual({})
    expect(buildPlanPrefill("aee_plan", [])).toEqual({})
  })
})
