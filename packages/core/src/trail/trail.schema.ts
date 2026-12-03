import { z } from "zod";
import { lessonIdSchema } from "../lesson/lesson.schema.ts";
import { courseIdSchema } from "../shared/id.schema.ts";

export const trailNodeStateSchema = z.enum(["firme", "fragil", "andamento", "liberado", "trancado"]);

export const trailNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  state: trailNodeStateSchema,
  requires: z.array(z.string()),
  lessonOnly: z.boolean(),
});

export const trailUnitSchema = z.object({
  lessonId: lessonIdSchema,
  title: z.string(),
  written: z.boolean(),
  nodes: z.array(trailNodeSchema).min(1),
});

export const trailSchema = z.object({
  courseId: courseIdSchema,
  title: z.string(),
  mapped: z.enum(["none", "partial", "full"]),
  units: z.array(trailUnitSchema),
  next: z.object({ lessonId: lessonIdSchema, nodeId: z.string() }).nullable(),
});
