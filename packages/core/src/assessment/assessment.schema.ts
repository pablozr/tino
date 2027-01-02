import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema } from "../shared/id.schema.ts";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { assessmentMistakeSchema } from "../mistake/mistake.schema.ts";
import { confidenceSchema } from "../calibration/calibration.schema.ts";

export const criterionVerdictSchema = z.enum(["atendido", "parcial", "nao_atendido"]);

export const VERDICT_WEIGHT = { atendido: 1, parcial: 0.5, nao_atendido: 0 } as const;

export const criterionResultSchema = z
  .object({
    criterion: z.string().min(1),
    verdict: criterionVerdictSchema,
    evidence: z.string(),
    justification: z.string().min(1),
  })
  .refine((r) => r.verdict === "nao_atendido" || r.evidence.trim() !== "", {
    path: ["evidence"],
    message: "evidência só pode ficar vazia quando o critério não foi atendido",
  });

export const assessmentItemRefSchema = z.discriminatedUnion("target", [
  z.object({ target: z.literal("exercise"), ...lessonRefSchema.shape }),
  z.object({ target: z.literal("card"), ...lessonRefSchema.shape, cardId: z.string().min(1) }),
]);

export const answerSchema = z.object({
  option: z.number().int().min(1).optional(),
  text: z.string().max(8000).default(""),
  // ausente nas avaliações anteriores à calibração
  confidence: confidenceSchema.optional(),
});

const reasoningStepSchema = z.object({
  quote: z.string().trim().min(1),
  // só no passo que não se sustenta
  gap: z.string().trim().min(1).optional(),
});

const reasoningShape = {
  steps: z.array(reasoningStepSchema).min(1).max(6),
  question: z.string().trim().min(1).nullable(),
};

type ReasoningShape = { steps: { gap?: string | undefined }[]; question: string | null };

function checkWeakStep(r: ReasoningShape, ctx: z.RefinementCtx) {
  const gaps = r.steps.filter((step) => step.gap !== undefined).length;
  if (gaps > 1) ctx.addIssue({ code: "custom", path: ["steps"], message: "só um passo pode não se sustentar" });
  if (r.question !== null && gaps === 0) ctx.addIssue({ code: "custom", path: ["question"], message: "a pergunta exige um passo que não se sustenta" });
}

export const reasoningSchema = z.object(reasoningShape).superRefine(checkWeakStep);

export const followUpVerdictSchema = z.enum(["fechou", "ainda_nao"]);

function checkFollowUp(f: ReasoningShape & { reply?: unknown; skipped?: true | undefined }, ctx: z.RefinementCtx) {
  checkWeakStep(f, ctx);
  if (f.reply !== undefined && f.skipped !== undefined) ctx.addIssue({ code: "custom", path: ["skipped"], message: "a pergunta foi respondida ou pulada, não os dois" });
  if ((f.reply !== undefined || f.skipped !== undefined) && f.question === null) ctx.addIssue({ code: "custom", path: ["question"], message: "sem pergunta não há resposta nem pulo" });
}

export const followUpSchema = z
  .object({
    ...reasoningShape,
    reply: z.object({ text: z.string().trim().min(1).max(8000), answeredAt: isoDateTimeSchema, verdict: followUpVerdictSchema.nullable() }).optional(),
    skipped: z.literal(true).optional(),
  })
  .superRefine(checkFollowUp);

export const assessmentSchema = z.object({
  id: z.string().min(1),
  item: assessmentItemRefSchema,
  answer: answerSchema,
  answeredAt: isoDateTimeSchema,
  elapsedMs: z.number().int().min(0).nullable(),
  status: z.enum(["corrigida", "pendente"]),
  score: z.number().int().min(0).max(100).nullable(),
  option: z.object({ chosen: z.number().int().min(1), expected: z.number().int().min(1), correct: z.boolean() }).nullable(),
  criteria: z.array(criterionResultSchema),
  gradedBy: z
    .discriminatedUnion("by", [
      z.object({ by: z.literal("core") }),
      z.object({ by: z.literal("grader"), model: z.string().min(1), runId: z.string().min(1) }),
    ])
    .nullable(),
  gradedAt: isoDateTimeSchema.nullable(),
  mistake: assessmentMistakeSchema.nullable().optional(),
  // só cartões: respondeu o caso novo (`variant`); ausente = a pergunta original
  variant: z.literal(true).optional(),
  // só exercícios corrigidos pelo corretor; nunca em pendente
  followUp: followUpSchema.optional(),
});

export const assessmentDaySchema = z.object({
  version: z.literal(1),
  date: isoDateSchema,
  assessments: z.array(assessmentSchema),
});

export const gradeItemSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  context: z.string().min(1).optional(),
  criteria: z.array(z.string().min(1)).min(1).max(6),
  answer: z.string().min(1),
  // opcional por causa dos casos de eval; só o exercício liga
  withReasoning: z.boolean().optional(),
});

export const graderOutputSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      criteria: z.array(criterionResultSchema),
      mistake: z.looseObject({}).nullable().optional(),
      reasoning: z.looseObject({}).nullable().optional(),
    }),
  ),
});

export const followUpItemSchema = z.object({
  exercise: gradeItemSchema,
  steps: reasoningShape.steps,
  question: z.string().min(1),
  reply: z.string().min(1).max(8000),
});

export const followUpOutputSchema = z.object({ verdict: followUpVerdictSchema, justification: z.string().min(1) });
