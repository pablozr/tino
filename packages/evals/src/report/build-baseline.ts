import type { EvalBaseline, EvalReport } from "@tino/core";

/**
 * Baseline nova a partir de uma execução ao vivo. Execução parcial (`--case`) troca só os casos rodados e
 * mantém o resto da baseline anterior; o custo total só é atualizado quando a suíte inteira roda.
 */
export function buildBaseline(input: {
  report: EvalReport;
  previous: EvalBaseline | null;
  partial: boolean;
  fingerprint: EvalBaseline["fingerprint"];
  caseHashes: Record<string, string>;
}): EvalBaseline {
  const { report, previous, partial } = input;
  const cases: EvalBaseline["cases"] = partial && previous ? { ...previous.cases } : {};
  for (const kase of report.cases) {
    cases[kase.id] = { passRate: kase.passRate, trials: kase.trials.length, caseHash: input.caseHashes[kase.id] ?? "unknown" };
  }
  const rates = Object.values(cases).map((entry) => entry.passRate);
  return {
    schemaVersion: 1,
    suite: partial ? "full" : report.config.suite,
    createdAt: report.finishedAt,
    commit: report.git.commit,
    trials: report.config.trials,
    promptVersions: report.versions.prompts,
    models: report.config.models,
    fingerprint: input.fingerprint,
    cases,
    totals: {
      passRate: rates.reduce((sum, rate) => sum + rate, 0) / rates.length,
      costUsdEstimate: partial && previous ? previous.totals.costUsdEstimate : report.totals.costUsdEstimate,
    },
    acceptedChanges: previous?.acceptedChanges ?? [],
  };
}
