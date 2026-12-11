import { z } from "zod";
import { courseIdSchema } from "../shared/id.schema.ts";

export const searchQuerySchema = z.object({
  text: z.string().trim().min(1).max(200),
  kinds: z.array(z.enum(["lesson", "course", "discovery"])).min(1).optional(),
  courseId: courseIdSchema.optional(),
  limit: z.number().int().min(1).max(20).default(8),
  offset: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
});

export const indexStatusSchema = z.object({
  state: z.enum(["empty", "syncing", "ready", "degraded"]),
  documents: z.number().int().min(0),
  lastSyncAt: z.string().nullable(),
  error: z.string().nullable(),
});
