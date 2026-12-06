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
});

export const graderOutputSchema = z.object({
  items: z.array(z.object({ id: z.string().min(1), criteria: z.array(criterionResultSchema), mistake: z.looseObject({}).nullable().optional() })),
});
