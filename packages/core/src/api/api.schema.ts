import { z } from "zod";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { savedIdSchema } from "../saved/saved.schema.ts";
import { itemStatusSchema } from "../session/session.schema.ts";

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(8000),
  context: z.object({ lessonRef: lessonRefSchema.optional(), savedId: savedIdSchema.optional() }).optional(),
});

/** POST /api/saved: um link ou um assunto solto. */
export const saveRequestSchema = z.object({ text: z.string().trim().min(1).max(2000) });

export const submitExerciseRequestSchema = z.object({
  option: z.number().int().min(1).optional(),
  text: z.string().max(8000).default(""),
  elapsedMs: z.number().int().min(0),
});

/** POST /api/reviews/answer: a resposta de um cartão de revisão da sessão de hoje. */
export const answerCardRequestSchema = submitExerciseRequestSchema.extend({ ...lessonRefSchema.shape, cardId: z.string().min(1).max(32) });

export const itemStatusRequestSchema = z.object({ status: itemStatusSchema });

export const completeLessonRequestSchema = lessonRefSchema;
