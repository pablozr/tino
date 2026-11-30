import { z } from "zod";
import { courseIdSchema, isoDateSchema } from "../shared/id.schema.ts";
import { lessonIdSchema, lessonMetaSchema } from "../lesson/lesson.schema.ts";

export const outlineItemSchema = z.object({
  id: lessonIdSchema,
  title: z.string().min(1),
  minutes: z.number().int().min(5).max(40).optional(),
});

export const courseFrontmatterSchema = z.object({
  title: z.string().min(1),
  goal: z.string().min(1),
  createdAt: isoDateSchema,
  outline: z.array(outlineItemSchema),
});

export const courseSchema = courseFrontmatterSchema.extend({
  id: courseIdSchema,
  description: z.string(),
});

export const courseSummarySchema = z.object({
  id: courseIdSchema,
  title: z.string(),
  goal: z.string(),
  lessons: z.array(lessonMetaSchema.extend({ written: z.literal(true) })),
  planned: z.array(outlineItemSchema),
  total: z.number().int().min(0),
});
