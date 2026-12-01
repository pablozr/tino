import { z } from "zod";
import { isoDateTimeSchema } from "../shared/id.schema.ts";
import { cardKindSchema } from "../lesson/lesson.schema.ts";

/** Faixas de nota de um cartão: a partir de `right` é certo, a partir de `partial` é parcial, abaixo é erro. O web importa daqui. */
export const REVIEW_SCORE = { right: 80, partial: 50 } as const;

// "curso/aula#cartao"
const cardKeySchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*\/\d{2}[a-z]?-[a-z0-9-]+#[a-z0-9]+(-[a-z0-9]+)*$/, "chave deve ser curso/aula#cartao");

export const fsrsCardStateSchema = z.object({
  due: isoDateTimeSchema,
  stability: z.number(),
  difficulty: z.number(),
  elapsedDays: z.number().int().min(0),
  scheduledDays: z.number().int().min(0),
  learningSteps: z.number().int().min(0),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  state: z.number().int().min(0).max(3),
  lastReview: isoDateTimeSchema.nullable(),
});

export const reviewCardSchema = z.object({
  kind: cardKindSchema,
  fsrs: fsrsCardStateSchema,
  pendingAssessmentId: z.string().min(1).nullable(),
  log: z.array(
    z.object({
      at: isoDateTimeSchema,
      rating: z.number().int().min(1).max(4),
      assessmentId: z.string().min(1).nullable(),
    }),
  ),
});

export const reviewStateSchema = z.object({
  version: z.literal(1),
  cards: z.record(cardKeySchema, reviewCardSchema),
});
