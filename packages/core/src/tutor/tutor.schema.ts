import { z } from "zod";
import { agentActionSchema } from "../conversation/conversation.schema.ts";
import { tutorErrorKindSchema } from "../session/session.schema.ts";

export const tutorEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("action"), action: agentActionSchema }),
  z.object({ type: z.literal("status"), text: z.string() }),
  z.object({ type: z.literal("error"), kind: tutorErrorKindSchema, message: z.string() }),
]);

export const tutorStatusSchema = z.object({
  apiKeyWasSet: z.boolean(),
  authTokenWasSet: z.boolean(),
  lastApiKeySource: z.string().nullable(),
});
