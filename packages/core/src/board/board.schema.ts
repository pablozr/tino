import { z } from "zod";
import { courseIdSchema } from "../shared/id.schema.ts";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";

export const boardCardSchema = z.object({
  id: z.string(),
  kind: z.enum(["lesson", "planned", "recall"]),
  title: z.string(),
  minutes: z.number().nullable(),
  lessonRef: lessonRefSchema.nullable(),
  scheduledFor: z.string().nullable(),
  completedAt: z.string().nullable(),
});

export const boardLaneSchema = z.object({
  courseId: courseIdSchema,
  title: z.string(),
  done: z.number().int().min(0),
  total: z.number().int().min(0),
  idleDays: z.number().nullable(),
  columns: z.object({
    saved: z.array(boardCardSchema),
    todo: z.array(boardCardSchema),
    week: z.array(boardCardSchema),
    done: z.array(boardCardSchema),
  }),
});

export const boardSchema = z.object({ pending: z.number().int().min(0), lanes: z.array(boardLaneSchema) });
