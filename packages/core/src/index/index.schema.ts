import { z } from "zod";
import { courseIdSchema } from "../shared/id.schema.ts";

export const searchQuerySchema = z.object({
  text: z.string().trim().min(1).max(200),
  kinds: z.array(z.enum(["lesson", "course"])).min(1).optional(),
  courseId: courseIdSchema.optional(),
  limit: z.number().int().min(1).max(20).default(8),
});
