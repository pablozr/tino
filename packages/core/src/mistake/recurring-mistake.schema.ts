import { z } from "zod";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { courseIdSchema, isoDateSchema, isoDateTimeSchema } from "../shared/id.schema.ts";
import { mistakePatternSchema } from "./mistake.schema.ts";

/** As aulas vêm ordenadas pela frequência com que o erro apareceu nelas. */
export const recurringMistakeSchema = mistakePatternSchema.extend({
  count: z.number().int().min(1),
  lastAt: isoDateTimeSchema,
  lessons: z.array(lessonRefSchema),
});

export const recurringMistakesQuerySchema = z.object({
  courseId: courseIdSchema.optional(),
  /** Cursos fora da consulta, como os arquivados. */
  excludeCourseIds: z.array(courseIdSchema).optional(),
  since: isoDateSchema,
  limit: z.number().int().min(1).max(50),
  minCount: z.number().int().min(1),
});
