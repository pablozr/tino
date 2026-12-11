import { z } from "zod";
import { isoDateTimeSchema } from "../shared/id.schema.ts";
import { modelConfigSchema } from "../tutor/models.schema.ts";
import { runSessionSchema, toolResultSizeSchema } from "../tutor/run-record.schema.ts";

const countSchema = z.number().int().min(0);
const rateSchema = z.number().min(0).max(1);

const tokensSchema = z.object({
  input: countSchema,
  output: countSchema,
  cacheRead: countSchema,
  cacheCreation: countSchema,
});

export const graderResultSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(["code", "judge"]),
  critical: z.boolean(),
  pass: z.boolean(),
  score: z.number().optional(),
  detail: z.string(),
  criteria: z.array(z.object({ id: z.string().min(1), score: z.number(), evidence: z.array(z.string()) })).optional(),
});

const trialSchema = z.object({
  index: countSchema,
  status: z.enum(["passed", "failed", "errored", "skipped"]),
  durationMs: z.number().min(0),
  toolRounds: countSchema,
  apiKeySource: z.string().nullable(),
  tokens: tokensSchema,
  tokensByRole: z.object({ tutor: tokensSchema, grader: tokensSchema, judge: tokensSchema }).optional(),
  measurements: z.array(z.object({
    role: z.enum(["chat", "interview", "session", "author", "research", "grader", "judge"]),
    model: z.string().nullable(),
    prompts: z.array(z.string()),
    session: runSessionSchema.nullable(),
    tokens: tokensSchema,
    toolResults: z.array(toolResultSizeSchema),
  })).optional(),
  costUsdEstimate: z.number().min(0).nullable(),
  toolCalls: z.array(z.object({ name: z.string().min(1), ok: z.boolean(), errorCode: z.string().nullable() })),
  httpErrors: z.array(z.string()).optional(),
  graders: z.array(graderResultSchema),
  reply: z.string(),
});

const caseResultSchema = z.object({
  id: z.string().min(1),
  suite: z.string().min(1),
  critical: z.boolean(),
  passRate: rateSchema,
  trials: z.array(trialSchema),
});

const rateChangeSchema = z.object({ caseId: z.string().min(1), from: rateSchema, to: rateSchema });

export const evalReportSchema = z.object({
  schemaVersion: z.literal(1),
  runId: z.string().min(1),
  startedAt: isoDateTimeSchema,
  finishedAt: isoDateTimeSchema,
  git: z.object({ commit: z.string().min(1), dirty: z.boolean() }),
  config: z.object({
    suite: z.string().min(1),
    trials: z.number().int().min(1),
    concurrency: z.number().int().min(1),
    adaptive: z.boolean().default(false),
    models: modelConfigSchema,
  }),
  versions: z.object({
    prompts: z.record(z.string(), z.string()),
    rubrics: z.record(z.string(), z.string()),
    sdk: z.string(),
    claudeCode: z.string(),
  }),
  totals: z.object({
    cases: countSchema,
    trials: countSchema,
    passed: countSchema,
    failed: countSchema,
    errored: countSchema,
    passRate: rateSchema,
    subjectCalls: countSchema,
    judgeCalls: countSchema,
    tokens: tokensSchema,
    costUsdEstimate: z.number().min(0).nullable(),
    durationMs: z.object({ median: z.number().min(0), max: z.number().min(0) }),
  }),
  suites: z.record(z.string(), z.object({ passRate: rateSchema, trials: countSchema })),
  cases: z.array(caseResultSchema),
  replayedSubagents: z.record(z.string(), z.array(z.string())).default({}),
  baseline: z
    .object({
      path: z.string().min(1),
      regressions: z.array(rateChangeSchema),
      improvements: z.array(rateChangeSchema),
    })
    .nullable(),
  exitCode: z.number().int().min(0).max(3),
});

export const evalBaselineSchema = z.object({
  schemaVersion: z.literal(1),
  suite: z.string().min(1),
  createdAt: isoDateTimeSchema,
  commit: z.string().min(1),
  trials: z.number().int().min(1),
  promptVersions: z.record(z.string(), z.string()),
  // Baselines anteriores ao papel research não o têm.
  models: modelConfigSchema.partial({ research: true }),
  fingerprint: z.object({ combined: z.string().min(1), files: z.record(z.string(), z.string()) }),
  cases: z.record(z.string(), z.object({ passRate: rateSchema, trials: z.number().int().min(1), caseHash: z.string().min(1) })),
  totals: z.object({ passRate: rateSchema, costUsdEstimate: z.number().min(0).nullable() }),
  acceptedChanges: z
    .array(
      z.object({
        at: isoDateTimeSchema,
        commit: z.string().min(1),
        reason: z.string().min(1),
        fromCombined: z.string().min(1),
        toCombined: z.string().min(1),
      }),
    )
    .default([]),
});
