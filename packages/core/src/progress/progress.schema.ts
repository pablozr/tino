import { z } from "zod";
import { isoDateTimeSchema } from "../shared/id.schema.ts";

export const lessonKeySchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*\/\d{2}[a-z]?-[a-z0-9-]+$/, "chave deve ser curso/aula");

export const progressSchema = z.object({
  version: z.literal(1),
  lessons: z.record(lessonKeySchema, z.object({ completedAt: isoDateTimeSchema })),
});
