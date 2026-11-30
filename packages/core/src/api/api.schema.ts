import { z } from "zod";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { itemStatusSchema } from "../session/session.schema.ts";

export const chatRequestSchema = z.object({
  message: z.string().min(1).max(8000),
  context: z.object({ lessonRef: lessonRefSchema.optional() }).optional(),
});

export const revealRequestSchema = z.object({
  option: z.number().int().min(1).optional(),
  text: z.string().max(8000).optional(),
});

export const submitExerciseRequestSchema = z.object({
  option: z.number().int().min(1).optional(),
  text: z.string().max(8000).default(""),
  elapsedMs: z.number().int().min(0),
});

export const itemStatusRequestSchema = z.object({ status: itemStatusSchema });

export const completeLessonRequestSchema = lessonRefSchema;
