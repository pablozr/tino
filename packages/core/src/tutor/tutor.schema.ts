import { z } from "zod";
import { agentActionSchema, stepKindSchema } from "../conversation/conversation.schema.ts";
import { tutorErrorKindSchema } from "../session/session.schema.ts";

export const tutorEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("text_delta"), text: z.string() }),
  z.object({ type: z.literal("thinking"), text: z.string() }),
  z.object({ type: z.literal("step_start"), id: z.string().min(1), kind: stepKindSchema, label: z.string().min(1), detail: z.string().optional() }),
  z.object({ type: z.literal("step_end"), id: z.string().min(1), ok: z.boolean(), ms: z.number().int().nonnegative() }),
  z.object({ type: z.literal("action"), action: agentActionSchema }),
  z.object({ type: z.literal("status"), text: z.string() }),
  z.object({ type: z.literal("error"), kind: tutorErrorKindSchema, message: z.string() }),
]);

export const tutorStatusSchema = z.object({
  apiKeyWasSet: z.boolean(),
  authTokenWasSet: z.boolean(),
  lastApiKeySource: z.string().nullable(),
});
