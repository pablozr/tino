import { parseArgs } from "node:util";
import { z } from "zod";
import { evalSuiteSchema, issueFromZod, modelNameSchema } from "@tino/core";
import type { Issue, ModelConfig, Result } from "@tino/core";

const suiteSchema = z.union([z.literal("smoke"), z.literal("full"), z.literal("judge-calibration"), evalSuiteSchema]);

const configSchema = z.strictObject({
  suite: suiteSchema.optional(),
  case: z.array(z.string().min(1)).default([]),
  trials: z.coerce.number().int().min(1).max(10).optional(),
  "model-session": modelNameSchema.optional(),
  "model-chat": modelNameSchema.optional(),
  "model-research": modelNameSchema.optional(),
  "model-author": modelNameSchema.optional(),
  "model-author-map-partial": modelNameSchema.optional(),
  "model-judge": modelNameSchema.optional(),
  "model-grader": modelNameSchema.optional(),
  concurrency: z.coerce.number().int().min(1).max(2).default(1),
  record: z.boolean().default(false),
  "fixed-trials": z.boolean().default(false),
  "live-subagents": z.boolean().default(false),
  "dry-run": z.boolean().default(false),
  baseline: z.string().min(1).optional(),
  "update-baseline": z.boolean().default(false),
  tolerance: z.coerce.number().min(0).max(1).default(0.34),
  yes: z.boolean().default(false),
  "max-calls": z.coerce.number().int().min(1).default(10),
});

type CliConfig = {
  suite: z.infer<typeof suiteSchema>;
  cases: string[];
  trials: number;
  overrides: Partial<ModelConfig>;
  concurrency: number;
  record: boolean;
  adaptive: boolean;
  liveSubagents: boolean;
  dryRun: boolean;
  baseline: string | undefined;
  updateBaseline: boolean;
  tolerance: number;
  yes: boolean;
  maxCalls: number;
};

/** Lê os argumentos da linha de comando e valida tudo com zod. Sem `--suite`, roda `smoke` (ou `full` quando há `--case`). */
export function parseConfig(argv: string[]): Result<CliConfig, Issue> {
  let values: Record<string, unknown>;
  try {
    values = parseArgs({
      args: argv,
      strict: true,
      options: {
        suite: { type: "string" },
        case: { type: "string", multiple: true },
        trials: { type: "string" },
        "model-session": { type: "string" },
        "model-chat": { type: "string" },
        "model-research": { type: "string" },
        "model-author": { type: "string" },
        "model-author-map-partial": { type: "string" },
        "model-judge": { type: "string" },
        "model-grader": { type: "string" },
        concurrency: { type: "string" },
        record: { type: "boolean" },
        "fixed-trials": { type: "boolean" },
        "live-subagents": { type: "boolean" },
        "dry-run": { type: "boolean" },
        baseline: { type: "string" },
        "update-baseline": { type: "boolean" },
        tolerance: { type: "string" },
        yes: { type: "boolean" },
        "max-calls": { type: "string" },
      },
    }).values;
  } catch (error) {
    return { ok: false, error: { message: error instanceof Error ? error.message : String(error) } };
  }
  const parsed = configSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: issueFromZod(parsed.error) };
  const data = parsed.data;
  const suite = data.suite ?? (data.case.length > 0 ? "full" : "smoke");
  const overrides: Partial<ModelConfig> = {};
  for (const role of ["session", "chat", "research", "author", "judge", "grader"] as const) {
    const name = data[`model-${role}`];
    if (name) overrides[role] = name;
  }
  if (data["model-author-map-partial"]) overrides.authorMapPartial = data["model-author-map-partial"];
  return {
    ok: true,
    value: {
      suite,
      cases: data.case,
      trials: data.trials ?? (suite === "smoke" ? 1 : 3),
      overrides,
      concurrency: data.concurrency,
      record: data.record,
      adaptive: !data["fixed-trials"],
      liveSubagents: data["live-subagents"],
      dryRun: data["dry-run"],
      baseline: data.baseline,
      updateBaseline: data["update-baseline"],
      tolerance: data.tolerance,
      yes: data.yes,
      maxCalls: data["max-calls"],
    },
  };
}
