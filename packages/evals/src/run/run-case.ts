import { join } from "node:path";
import type { EvalCase, EvalObservation, EvalReport, GraderResult, ModelConfig, Result, RunRecord, TutorErrorKind } from "@tino/core";
import { graders, invariantNames } from "../graders/registry.ts";
import { runTrial } from "./run-trial.ts";

type QueryFn = Parameters<typeof runTrial>[0]["queryFn"];
type Trial = EvalReport["cases"][number]["trials"][number];

/** Avalia a observação com um juiz de modelo; o runner só conhece este contrato. */
type Judge = (observation: EvalObservation, kase: EvalCase) => Promise<Result<{ results: GraderResult[]; runs: RunRecord[] }, { kind: TutorErrorKind; message: string }>>;

const INFRA_ERRORS: TutorErrorKind[] = ["limit", "auth"];

function gradeCode(observation: EvalObservation, kase: EvalCase): GraderResult[] {
  const entries = [...invariantNames.map((grader) => ({ grader })), ...kase.expect.code];
  return entries.map(({ grader: name, ...params }) => {
    const grader = graders[name];
    if (!grader) throw new Error(`Corretor "${name}" não existe.`);
    return grader.run(observation, params, kase);
  });
}

function skippedTrial(index: number): Trial {
  return { index, status: "skipped", durationMs: 0, toolRounds: 0, apiKeySource: null, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }, costUsdEstimate: null, toolCalls: [], graders: [], reply: "" };
}

/** Caso que não chegou a rodar porque um erro de infraestrutura parou a suíte. */
export function skippedCase(kase: EvalCase, trials: number) {
  return { id: kase.id, suite: kase.suite, critical: kase.critical, passRate: 0, trials: Array.from({ length: trials }, (_, index) => skippedTrial(index)), runs: [] as RunRecord[], stopped: null as TutorErrorKind | null };
}

/** Roda `trials` tentativas em série (cada uma com vault novo) e corrige cada uma. Para ao primeiro erro de limite ou autenticação. */
export async function runCase(input: {
  kase: EvalCase;
  trials: number;
  fixturesDir: string;
  models: ModelConfig;
  queryFnFor: (kase: EvalCase, trialIndex: number) => QueryFn;
  judge?: Judge;
  env?: Record<string, string | undefined>;
}) {
  const { kase } = input;
  const outcomes: { trial: Trial; runs: RunRecord[] }[] = [];
  let stopped: TutorErrorKind | null = null;
  for (let index = 0; index < input.trials; index += 1) {
    if (stopped) {
      outcomes.push({ trial: skippedTrial(index), runs: [] });
      continue;
    }
    const { observation, runs } = await runTrial({ kase, trialIndex: index, fixtureDir: join(input.fixturesDir, kase.vault), models: input.models, queryFn: input.queryFnFor(kase, index), env: input.env });
    const results = gradeCode(observation, kase);
    const allRuns = [...runs];
    let errored = observation.error !== null && kase.expectError === undefined;
    if (!errored && kase.expect.judge.length > 0 && input.judge) {
      const verdict = await input.judge(observation, kase);
      if (verdict.ok) {
        results.push(...verdict.value.results);
        allRuns.push(...verdict.value.runs);
      } else {
        errored = true;
        results.push({ name: "judge", kind: "judge", critical: false, pass: false, detail: `${verdict.error.kind}: ${verdict.error.message}` });
      }
    }
    const kind = observation.error?.kind;
    if (kind && INFRA_ERRORS.includes(kind)) stopped = kind;
    outcomes.push({
      runs: allRuns,
      trial: {
        index,
        status: errored ? "errored" : results.every((result) => result.pass) ? "passed" : "failed",
        durationMs: observation.durationMs,
        toolRounds: Math.max(0, ...runs.map((run) => run.toolRounds)),
        apiKeySource: runs.find((run) => run.apiKeySource !== null)?.apiKeySource ?? null,
        tokens: {
          input: allRuns.reduce((sum, run) => sum + run.usage.inputTokens, 0),
          output: allRuns.reduce((sum, run) => sum + run.usage.outputTokens, 0),
          cacheRead: allRuns.reduce((sum, run) => sum + run.usage.cacheReadInputTokens, 0),
          cacheCreation: allRuns.reduce((sum, run) => sum + run.usage.cacheCreationInputTokens, 0),
        },
        costUsdEstimate: allRuns.some((run) => run.costUsdEstimate !== null) ? allRuns.reduce((sum, run) => sum + (run.costUsdEstimate ?? 0), 0) : null,
        toolCalls: runs.flatMap((run) => run.toolCalls.map(({ name, ok, errorCode }) => ({ name, ok, errorCode }))),
        graders: results,
        reply: observation.replyText,
      },
    });
  }
  const scored = outcomes.filter(({ trial }) => trial.status !== "skipped");
  const passed = scored.filter(({ trial }) => trial.status === "passed").length;
  return {
    id: kase.id,
    suite: kase.suite,
    critical: kase.critical,
    passRate: scored.length === 0 ? 0 : passed / scored.length,
    trials: outcomes.map(({ trial }) => trial),
    runs: outcomes.flatMap(({ runs }) => runs),
    stopped,
  };
}
