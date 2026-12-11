import type { GraderPort, ModelConfig, RunRecord } from "@tino/core";
import { DEFAULT_LIMITS } from "../config/limits.ts";
import type { Limits } from "../config/limits.ts";
import { cleanAgentEnv } from "../env/clean-env.ts";
import { withLangfuse } from "../run/langfuse.ts";
import { defaultQueryFn } from "../run/query-fn.ts";
import type { QueryFn } from "../run/query-fn.ts";
import { runFollowUp } from "./run-follow-up.ts";
import { runGrading } from "./run-grading.ts";

/** Corretor sobre o Claude Agent SDK, num query próprio e sem ferramentas. Roda com a assinatura do usuário, como o tutor. */
export function createClaudeGrader(opts: {
  models: ModelConfig;
  cwd: string;
  env?: Record<string, string | undefined>;
  limits?: Limits["grader"];
  queryFn?: QueryFn;
  now?: () => Date;
  onRun?: (record: RunRecord) => void;
}): GraderPort {
  const env = opts.env ?? process.env;
  const deps = {
    models: opts.models,
    env: cleanAgentEnv(env).env,
    cwd: opts.cwd,
    limits: opts.limits ?? DEFAULT_LIMITS.grader,
    queryFn: opts.queryFn ?? defaultQueryFn,
    now: opts.now ?? (() => new Date()),
    onRun: withLangfuse(env, opts.onRun),
  };
  return { grade: (input) => runGrading(deps, input), checkFollowUp: (input) => runFollowUp(deps, input) };
}
