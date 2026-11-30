import { z } from "zod";
import { courseIdSchema, isoDateSchema } from "../shared/id.schema.ts";

export const profileFrontmatterSchema = z.object({
  updatedAt: isoDateSchema,
  repos: z.array(z.string().min(1)).optional(),
});

export const profileSchema = profileFrontmatterSchema.extend({ body: z.string() });

export const planFrontmatterSchema = z.object({
  currentCourse: courseIdSchema.optional(),
  dailyMinutes: z.number().int().min(10).max(90).default(25),
  startedOn: isoDateSchema.optional(),
  weeks: z.number().int().min(1).max(52).optional(),
});

export const planSchema = planFrontmatterSchema.extend({ body: z.string() });
