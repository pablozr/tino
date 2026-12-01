import { z } from "zod";
import { courseIdSchema, isoDateTimeSchema } from "../shared/id.schema.ts";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { savedIdSchema, savedKindSchema, savedUrlSchema } from "../saved/saved.schema.ts";

export const boardCardSchema = z.object({
  id: z.string(),
  kind: z.enum(["lesson", "planned", "recall", "saved"]),
  title: z.string(),
  minutes: z.number().nullable(),
  lessonRef: lessonRefSchema.nullable(),
  scheduledFor: z.string().nullable(),
  completedAt: z.string().nullable(),
  result: z.object({ right: z.number().int().min(0), total: z.number().int().min(1), backToReview: z.boolean() }).nullable(),
  saved: z.object({ id: savedIdSchema, kind: savedKindSchema, url: savedUrlSchema.nullable(), savedAt: isoDateTimeSchema }).nullable(),
});

export const boardLaneSchema = z.object({
  courseId: courseIdSchema,
  title: z.string(),
  done: z.number().int().min(0),
  total: z.number().int().min(0),
  idleDays: z.number().nullable(),
  accuracy: z.number().int().min(0).max(100).nullable(),
  columns: z.object({
    saved: z.array(boardCardSchema),
    todo: z.array(boardCardSchema),
    week: z.array(boardCardSchema),
    done: z.array(boardCardSchema),
  }),
});

export const boardSchema = z.object({ pending: z.number().int().min(0), inbox: z.array(boardCardSchema), lanes: z.array(boardLaneSchema) });
