import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema } from "../shared/id.schema.ts";
import { cardKindSchema, lessonRefSchema } from "../lesson/lesson.schema.ts";

export const itemStatusSchema = z.enum(["pending", "done", "skipped"]);

export const generationStateSchema = z.enum(["running", "done", "failed", "skipped"]);

export const tutorErrorKindSchema = z.enum(["limit", "auth", "network", "invalid", "timeout", "unknown"]);

const itemBase = {
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  minutes: z.number().int().min(1).max(60),
  status: itemStatusSchema,
  lessonRef: lessonRefSchema,
};

export const recallItemSchema = z.object({
  ...itemBase,
  kind: z.literal("recall"),
  question: z.string().min(1),
  answer: z.string().min(1),
});

export const lessonItemSchema = z.object({ ...itemBase, kind: z.literal("lesson") });

export const reviewItemSchema = z.object({
  ...itemBase,
  kind: z.literal("review"),
  cards: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: cardKindSchema,
        prompt: z.string().min(1),
        options: z.array(z.string().min(1)).min(2).max(6).optional(),
        status: z.enum(["pending", "answered"]),
      }),
    )
    .min(1),
});

export const sessionItemSchema = z.discriminatedUnion("kind", [recallItemSchema, lessonItemSchema, reviewItemSchema]);

export const generationSchema = z.object({
  state: generationStateSchema,
  attemptedAt: isoDateTimeSchema.nullable(),
  finishedAt: isoDateTimeSchema.nullable(),
  errorKind: tutorErrorKindSchema.nullable(),
});

export const todaySessionSchema = z.object({
  version: z.literal(1),
  date: isoDateSchema,
  source: z.enum(["agent", "fallback"]),
  rationale: z.string(),
  notice: z.string().nullable(),
  generation: generationSchema,
  items: z.array(sessionItemSchema),
});

export const sessionDraftSchema = z.object({
  rationale: z.string().min(1),
  items: z.array(z.object({ kind: z.literal("lesson"), lessonRef: lessonRefSchema })).min(1),
});
