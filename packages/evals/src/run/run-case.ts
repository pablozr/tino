import { join } from "node:path";
import type { QueryFn } from "@tino/agent";
import type { EvalCase, EvalObservation, EvalReport, GraderResult, ModelConfig, Result, RunRecord, TutorErrorKind } from "@tino/core";
import { graders, invariantNames } from "../graders/registry.ts";
import { MIN_CRITERION } from "../judge/run-judge.ts";
import { sumRunTokens } from "../report/statistics.ts";
import { runTrial } from "./run-trial.ts";

type Trial = EvalReport["cases"][number]["trials"][number];

/** Avalia a observação com um juiz de modelo; o runner só conhece este contrato. */
type Judge = (observation: EvalObservation, kase: EvalCase) => Promise<Result<{ results: GraderResult[]; runs: RunRecord[] }, { kind: TutorErrorKind; message: string; runs?: RunRecord[] }>>;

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

/**
 * Nota do juiz no limite: um único critério caindo 1 ponto reprovaria a rubrica
 * (algum critério já no mínimo, ou a média menos 1/n abaixo de `minScore`).
 */
function isBorderline(results: GraderResult[], kase: EvalCase): boolean {
  return results.some((result) => {
    if (result.kind !== "judge" || !result.criteria || result.criteria.length === 0) return false;
    const minScore = kase.expect.judge.find((entry) => `judge:${entry.rubric}` === result.name)?.minScore;
    if (minScore === undefined) return false;
    const scores = result.criteria.map((criterion) => criterion.score);
    const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    return scores.some((score) => score <= MIN_CRITERION) || mean - 1 / scores.length < minScore;
  });
}

/**
 * Roda até `trials` tentativas em série (cada uma com vault novo) e corrige cada uma. Para ao primeiro erro de limite ou autenticação.
 * Com `adaptive`, um caso não crítico que passa na primeira tentativa, sem nota do juiz no limite, roda só ela.
 */
export async function runCase(input: {
  kase: EvalCase;
  trials: number;
  fixturesDir: string;
  models: ModelConfig;
  queryFnFor: (kase: EvalCase, trialIndex: number) => QueryFn;
  judge?: Judge;
  adaptive?: boolean;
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
    const { observation, runs, httpErrors } = await runTrial({ kase, trialIndex: index, fixtureDir: join(input.fixturesDir, kase.vault), models: input.models, queryFn: input.queryFnFor(kase, index), env: input.env });
    const results = gradeCode(observation, kase);
    const allRuns = [...runs];
    let errored = observation.error !== null && kase.expectError === undefined;
    if (!errored && kase.expect.judge.length > 0 && input.judge) {
      const verdict = await input.judge(observation, kase);
      if (verdict.ok) {
        results.push(...verdict.value.results);
        allRuns.push(...verdict.value.runs);
      } else {
        allRuns.push(...(verdict.error.runs ?? []));
        errored = true;
        results.push({ name: "judge", kind: "judge", critical: false, pass: false, detail: `${verdict.error.kind}: ${verdict.error.message}` });
      }
    }
    const kind = observation.error?.kind;
    if (kind && INFRA_ERRORS.includes(kind)) stopped = kind;
    const byRole = Object.groupBy(allRuns, ({ kind }) => kind === "judge" || kind === "grader" ? kind : "tutor");
    outcomes.push({
      runs: allRuns,
      trial: {
        index,
        status: errored ? "errored" : results.every((result) => result.pass) ? "passed" : "failed",
        durationMs: observation.durationMs,
        toolRounds: Math.max(0, ...runs.map((run) => run.toolRounds)),
        apiKeySource: runs.find((run) => run.apiKeySource !== null)?.apiKeySource ?? null,
        tokens: sumRunTokens(allRuns),
        measurements: allRuns.map((run) => ({
          role: run.kind === "chat-turn" ? (Object.hasOwn(run.promptVersions, "interview.system") ? "interview" : "chat") : run.kind,
          model: run.model,
          prompts: Object.keys(run.promptVersions),
          session: run.session ?? null,
          tokens: sumRunTokens([run]),
          toolResults: run.toolResults ?? [],
        })),
        tokensByRole: {
          tutor: sumRunTokens(byRole.tutor ?? []),
          grader: sumRunTokens(byRole.grader ?? []),
          judge: sumRunTokens(byRole.judge ?? []),
        },
        costUsdEstimate: allRuns.some((run) => run.costUsdEstimate !== null) ? allRuns.reduce((sum, run) => sum + (run.costUsdEstimate ?? 0), 0) : null,
        toolCalls: runs.flatMap((run) => run.toolCalls.map(({ name, ok, errorCode }) => ({ name, ok, errorCode }))),
        ...(httpErrors.length > 0 ? { httpErrors } : {}),
        graders: results,
        reply: observation.replyText,
      },
    });
    const first = outcomes[0]?.trial;
    if (index === 0 && input.adaptive && !kase.critical && first?.status === "passed" && !isBorderline(first.graders, kase)) break;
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
