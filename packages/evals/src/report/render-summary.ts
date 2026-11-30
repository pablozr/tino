import type { EvalReport } from "@tino/core";

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

/** Resumo em markdown para ler no terminal ou colar numa issue. Mostra primeiro o que falhou. */
export function renderSummary(report: EvalReport): string {
  const { totals } = report;
  const lines = [
    `# Eval ${report.runId}`,
    "",
    `- Suite: ${report.config.suite}, ${report.config.trials} trial(s) per case, commit ${report.git.commit}${report.git.dirty ? " (dirty)" : ""}`,
    `- Pass rate: ${percent(totals.passRate)} (${totals.passed} passed, ${totals.failed} failed, ${totals.errored} errored) over ${totals.cases} case(s)`,
    `- Calls: ${totals.subjectCalls} agent, ${totals.judgeCalls} judge; cost estimate ${totals.costUsdEstimate === null ? "n/a" : `US$ ${totals.costUsdEstimate.toFixed(2)}`}`,
    `- Duration per trial: median ${Math.round(totals.durationMs.median)} ms, max ${Math.round(totals.durationMs.max)} ms`,
    `- Exit code: ${report.exitCode}`,
    "",
    "## Cases",
    "",
    "| Case | Suite | Pass rate | Trials |",
    "| --- | --- | --- | --- |",
    ...report.cases.map((kase) => `| ${kase.id}${kase.critical ? " (critical)" : ""} | ${kase.suite} | ${percent(kase.passRate)} | ${kase.trials.map((trial) => trial.status).join(", ")} |`),
  ];
  const failures = report.cases.flatMap((kase) =>
    kase.trials.flatMap((trial) => trial.graders.filter((grader) => !grader.pass).map((grader) => `- ${kase.id} #${trial.index}: ${grader.name}${grader.critical ? " (critical)" : ""}: ${grader.detail}`)),
  );
  if (failures.length > 0) lines.push("", "## Failed graders", "", ...failures);
  if (report.baseline) {
    const change = (c: { caseId: string; from: number; to: number }) => `- ${c.caseId}: ${percent(c.from)} -> ${percent(c.to)}`;
    lines.push("", `## Baseline (${report.baseline.path})`, "", "Regressions:", ...(report.baseline.regressions.length > 0 ? report.baseline.regressions.map(change) : ["- none"]), "", "Improvements:", ...(report.baseline.improvements.length > 0 ? report.baseline.improvements.map(change) : ["- none"]));
  } else {
    lines.push("", "No baseline to compare against.");
  }
  return `${lines.join("\n")}\n`;
}
