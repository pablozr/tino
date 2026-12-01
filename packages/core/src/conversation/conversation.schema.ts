import { z } from "zod";
import { courseIdSchema, isoDateTimeSchema } from "../shared/id.schema.ts";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";
import { tutorErrorKindSchema } from "../session/session.schema.ts";

export const appLinkSchema = z.discriminatedUnion("screen", [
  lessonRefSchema.extend({ screen: z.literal("lesson") }),
  z.object({ screen: z.literal("today") }),
  z.object({ screen: z.literal("board") }),
  z.object({ screen: z.literal("study"), courseId: courseIdSchema }),
]);

export const agentActionSchema = z.object({
  verb: z.enum(["created", "changed", "saved", "resolved", "discarded"]),
  target: z.enum(["course", "lesson", "session", "profile", "plan", "saved"]),
  label: z.string().min(1),
  detail: z.string().optional(),
  link: appLinkSchema.optional(),
});

export const conversationEntrySchema = z.object({
  at: isoDateTimeSchema,
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  actions: z.array(agentActionSchema).optional(),
  error: z.object({ kind: tutorErrorKindSchema, message: z.string() }).optional(),
});
