import type { GraderPort, Language, ModelConfig, RunRecord } from "@tino/core";
import { DEFAULT_LIMITS } from "../../config/limits.ts";
import type { Limits } from "../../config/limits.ts";
import { cleanAgentEnv } from "../../runtime/claude/clean-env.ts";
import { createClaudeRuntime } from "../../runtime/claude/claude-runtime.ts";
import type { QueryFn } from "../../runtime/claude/query-fn.ts";
import type { ModelRuntime } from "../../runtime/model-runtime.ts";
import { runFollowUp } from "./run-follow-up.ts";
import { runGrading } from "./run-grading.ts";

/** Corretor sobre o Claude Agent SDK, num query próprio e sem ferramentas. Roda com a assinatura do usuário, como o tutor. */
export function createClaudeGrader(opts: {
  models: ModelConfig;
  cwd: string;
  env?: Record<string, string | undefined>;
  limits?: Limits["grader"];
  queryFn?: QueryFn;
  runtime?: ModelRuntime;
  language?: () => Promise<Language>;
  now?: () => Date;
  onRun?: (record: RunRecord) => void;
}): GraderPort {
  const deps = {
    models: opts.models,
    env: cleanAgentEnv(opts.env ?? process.env).env,
    cwd: opts.cwd,
    limits: opts.limits ?? DEFAULT_LIMITS.grader,
    runtime: opts.runtime ?? createClaudeRuntime(opts.queryFn),
    now: opts.now ?? (() => new Date()),
    onRun: opts.onRun ?? (() => {}),
    ...(opts.language ? { language: opts.language } : {}),
  };
  return { grade: (input) => runGrading(deps, input), checkFollowUp: (input) => runFollowUp(deps, input) };
}
