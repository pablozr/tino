import { z } from "zod";
import { isoDateTimeSchema } from "../shared/id.schema.ts";
import { tutorErrorKindSchema } from "../session/session.schema.ts";

import { modelEffortSchema } from "./models.schema.ts";

const countSchema = z.number().int().min(0);
export const runSessionSchema = z.enum(["new", "continued", "reopened"]);
export const toolResultSizeSchema = z.object({ name: z.string().min(1), bytes: countSchema });

export const runRecordSchema = z.object({
  version: z.literal(1),
  runId: z.string().min(1),
  parentRunId: z.string().min(1).nullable(),
  kind: z.enum(["chat-turn", "session", "research", "author", "judge", "grader"]),
  startedAt: isoDateTimeSchema,
  durationMs: z.number().min(0),
  model: z.string().min(1).nullable(),
  effort: modelEffortSchema.optional(),
  promptVersions: z.record(z.string(), z.string()),
  apiKeySource: z.string().nullable(),
  numTurns: countSchema.nullable(),
  toolRounds: countSchema,
  session: runSessionSchema.optional(),
  toolResults: z.array(toolResultSizeSchema).optional(),
  toolCalls: z.array(
    z.object({
      name: z.string().min(1),
      ok: z.boolean(),
      errorCode: z.string().nullable(),
      durationMs: z.number().min(0),
    }),
  ),
  deniedTools: z.array(z.string()),
  usage: z.object({
    inputTokens: countSchema,
    outputTokens: countSchema,
    cacheReadInputTokens: countSchema,
    cacheCreationInputTokens: countSchema,
  }),
  costUsdEstimate: z.number().min(0).nullable(),
  resultSubtype: z.string().nullable(),
  outcome: z.enum(["ok", "error", "aborted"]),
  errorKind: tutorErrorKindSchema.nullable(),
});
