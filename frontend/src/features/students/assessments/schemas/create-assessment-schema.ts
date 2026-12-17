import { z } from "zod"

import { hasAnswer, instrumentTypes } from "../instrument-definitions"

const answerSchema = z.union([
  z.string(),
  z.array(z.string()),
  z.array(z.record(z.string(), z.string())),
])

type Answer = z.infer<typeof answerSchema>

// O React Hook Form entrega `false` para caixas não marcadas e `null` para
// opções não escolhidas. São perguntas sem resposta, não erros.
const answersSchema = z
  .record(z.string(), answerSchema.or(z.literal(false)).nullish())
  .transform((answers) =>
    Object.fromEntries(
      Object.entries(answers).filter((entry): entry is [string, Answer] => entry[1] != null && entry[1] !== false),
    ),
  )

export const createAssessmentSchema = z.object({
  title: z.string().min(3, "O título precisa ter pelo menos 3 caracteres"),
  assessment_type: z.enum(instrumentTypes, {
    message: "Selecione um dos modelos disponíveis",
  }),
  assessment_data: answersSchema,
}).superRefine((data, context) => {
  if (!Object.values(data.assessment_data).some(hasAnswer)) {
    context.addIssue({
      code: "custom",
      path: ["assessment_data"],
      message: "Preencha ao menos uma resposta do instrumental",
    })
  }
})

export type CreateAssessmentFormData = z.input<typeof createAssessmentSchema>
export type CreateAssessmentData = z.output<typeof createAssessmentSchema>
