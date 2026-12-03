import { z } from "zod";
import { modelNameSchema } from "../tutor/models.schema.ts";

export const subagentPromptSchema = z.enum(["author-course", "author-lesson", "discover-topics"]);

export const subagentRecordingSchema = z.object({
  caseId: z.string().min(1),
  recordedAt: z.string().min(1),
  calls: z.array(
    z.object({
      prompt: subagentPromptSchema,
      fingerprint: z.string().min(1),
      model: modelNameSchema,
      messages: z.array(z.record(z.string(), z.unknown())).min(1),
    }),
  ),
});
