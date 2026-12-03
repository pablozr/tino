import type { EvalBaseline, EvalReport, ModelConfig, RunRecord } from "@tino/core";
import { compareBaseline } from "./compare-baseline.ts";

type CaseResult = EvalReport["cases"][number] & { runs: RunRecord[]; stopped: string | null };

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/**
 * Monta o relatório. Código de saída: 1 se houve falha crítica ou regressão contra a baseline;
 * senão 2 se alguma tentativa teve erro de infraestrutura (limite, autenticação, rede) ou foi pulada; senão 0.
 */
export function buildReport(input: {
  runId: string;
  startedAt: string;
  finishedAt: string;
  git: EvalReport["git"];
  config: { suite: string; trials: number; concurrency: number; adaptive: boolean; models: ModelConfig };
  versions: EvalReport["versions"];
  cases: CaseResult[];
  replayedSubagents: EvalReport["replayedSubagents"];
  baseline: { path: string; value: EvalBaseline } | null;
  tolerance: number;
}): EvalReport {
  const trials = input.cases.flatMap((kase) => kase.trials);
  const scored = trials.filter((trial) => trial.status !== "skipped");
  const count = (status: string) => scored.filter((trial) => trial.status === status).length;
  const runs = input.cases.flatMap((kase) => kase.runs);
  const costs = runs.map((run) => run.costUsdEstimate).filter((cost): cost is number => cost !== null);
  const durations = scored.map((trial) => trial.durationMs);
  const sum = (pick: (run: RunRecord) => number) => runs.reduce((total, run) => total + pick(run), 0);

  const suites: EvalReport["suites"] = {};
  for (const kase of input.cases) {
    const own = kase.trials.filter((trial) => trial.status !== "skipped");
    const entry = suites[kase.suite] ?? { passRate: 0, trials: 0 };
    const passed = Math.round(entry.passRate * entry.trials) + own.filter((trial) => trial.status === "passed").length;
    const total = entry.trials + own.length;
    suites[kase.suite] = { passRate: total === 0 ? 0 : passed / total, trials: total };
  }

  const comparison = compareBaseline(input.cases, input.baseline?.value ?? null, input.tolerance);
  const regressed = comparison.regressions.length > 0 || comparison.criticalFailures.length > 0;
  const infra = count("errored") > 0 || trials.some((trial) => trial.status === "skipped");

  return {
    schemaVersion: 1,
    runId: input.runId,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    git: input.git,
    config: input.config,
    versions: input.versions,
    totals: {
      cases: input.cases.length,
      trials: scored.length,
      passed: count("passed"),
      failed: count("failed"),
      errored: count("errored"),
      passRate: scored.length === 0 ? 0 : count("passed") / scored.length,
      subjectCalls: runs.filter((run) => run.kind !== "judge").length,
      judgeCalls: runs.filter((run) => run.kind === "judge").length,
      tokens: {
        input: sum((run) => run.usage.inputTokens),
        output: sum((run) => run.usage.outputTokens),
        cacheRead: sum((run) => run.usage.cacheReadInputTokens),
        cacheCreation: sum((run) => run.usage.cacheCreationInputTokens),
      },
      costUsdEstimate: costs.length === 0 ? null : costs.reduce((total, cost) => total + cost, 0),
      durationMs: { median: median(durations), max: Math.max(0, ...durations) },
    },
    suites,
    cases: input.cases.map(({ id, suite, critical, passRate, trials: caseTrials }) => ({ id, suite, critical, passRate, trials: caseTrials })),
    replayedSubagents: input.replayedSubagents,
    baseline: input.baseline ? { path: input.baseline.path, regressions: comparison.regressions.map(({ caseId, from, to }) => ({ caseId, from, to })), improvements: comparison.improvements } : null,
    exitCode: regressed ? 1 : infra ? 2 : 0,
  };
}
