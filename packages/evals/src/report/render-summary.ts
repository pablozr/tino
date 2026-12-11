import type { EvalReport } from "@tino/core";
import { median } from "./statistics.ts";

const percent = (rate: number) => `${Math.round(rate * 100)}%`;
const tokenFields = ["input", "output", "cacheRead", "cacheCreation"] as const;
const tokenColumns = "Input | Output | Cache read | Cache creation";
type Trial = EvalReport["cases"][number]["trials"][number];

function tokenStats(label: string, samples: readonly Trial["tokens"][]): string {
  const stats = tokenFields.map((field) => {
    const values = samples.map((sample) => sample[field]);
    const total = values.reduce((sum, value) => sum + value, 0);
    return values.length === 0 ? "0 / n/a / n/a" : `${total} / ${(total / values.length).toFixed(2)} / ${median(values)}`;
  });
  return `| ${label} | ${samples.length} | ${stats.join(" | ")} |`;
}

/** Resumo em markdown para ler no terminal ou colar numa issue. Mostra primeiro o que falhou. */
export function renderSummary(report: EvalReport): string {
  const { totals } = report;
  const replayed = Object.entries(report.replayedSubagents);
  const replayedCalls = replayed.reduce((sum, [, prompts]) => sum + prompts.length, 0);
  const escalated = report.cases.filter((kase) => !kase.critical && kase.trials.length > 1).map((kase) => kase.id);
  const lines = [
    `# Eval ${report.runId}`,
    "",
    `- Suite: ${report.config.suite}, ${report.config.adaptive ? `adaptive trials (1, up to ${report.config.trials}; critical always ${report.config.trials})` : `${report.config.trials} trial(s) per case`}, commit ${report.git.commit}${report.git.dirty ? " (dirty)" : ""}`,
    `- Pass rate: ${percent(totals.passRate)} (${totals.passed} passed, ${totals.failed} failed, ${totals.errored} errored) over ${totals.cases} case(s)`,
    `- Calls: ${totals.subjectCalls} agent, ${totals.judgeCalls} judge${replayedCalls > 0 ? ` (${replayedCalls} subagent call(s) replayed)` : ""}; cost estimate ${totals.costUsdEstimate === null ? "n/a" : `US$ ${totals.costUsdEstimate.toFixed(2)}`}`,
    `- Duration per trial: median ${Math.round(totals.durationMs.median)} ms, max ${Math.round(totals.durationMs.max)} ms`,
    ...(report.config.adaptive ? [`- Escalated: ${escalated.length > 0 ? escalated.join(", ") : "none"}`] : []),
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
  const httpErrors = report.cases.flatMap((kase) => kase.trials.flatMap((trial) =>
    (trial.httpErrors ?? []).flatMap((error) => [`- ${kase.id} #${trial.index}`, "", `      ${error}`, ""])));
  if (httpErrors.length > 0) lines.push("", "## SDK HTTP errors", "", ...httpErrors);
  if (replayed.length > 0) {
    lines.push("", "## Replayed subagent outputs", "", ...replayed.map(([caseId, prompts]) => `- ${caseId}: ${prompts.join(", ")}`), "", "Judge rubrics didactics, level-fit and discovery-fit were skipped on those trials; use --live-subagents to run them live.");
  }
  if (report.baseline) {
    const change = (c: { caseId: string; from: number; to: number }) => `- ${c.caseId}: ${percent(c.from)} -> ${percent(c.to)}`;
    lines.push("", `## Baseline (${report.baseline.path})`, "", "Regressions:", ...(report.baseline.regressions.length > 0 ? report.baseline.regressions.map(change) : ["- none"]), "", "Improvements:", ...(report.baseline.improvements.length > 0 ? report.baseline.improvements.map(change) : ["- none"]));
  } else {
    lines.push("", "No baseline to compare against.");
  }

  const byCase = report.cases.map(({ id, suite, trials }) => ({ id, suite, trials: trials.filter(({ status }) => status !== "skipped") }));
  const attempts = byCase.flatMap(({ trials }) => trials);
  const bySuite = Map.groupBy(byCase, ({ suite }) => suite);
  lines.push(
    "", "## Recorded tokens", "",
    "Each aggregate shows total / mean per trial / median per trial. Failed and errored trials count; skipped trials do not. SDK calls without a final result may omit usage.",
    "",
    `| Scope | Trials | ${tokenColumns} |`,
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    tokenStats("All trials", attempts.map(({ tokens }) => tokens)),
    ...Array.from(bySuite, ([suite, cases]) => tokenStats(`Suite: ${suite}`, cases.flatMap(({ trials }) => trials.map(({ tokens }) => tokens)))),
    ...byCase.map(({ id, trials }) => tokenStats(`Case: ${id}`, trials.map(({ tokens }) => tokens))),
  );

  const roles = attempts.flatMap(({ tokensByRole }) => tokensByRole === undefined ? [] : [tokensByRole]);
  if (roles.length > 0 && roles.length === attempts.length) {
    lines.push(
      "", "### By role", "",
      "Tutor includes authoring and research. Trials with no usage for a role count as zero for that role.",
      "",
      `| Role | Trials | ${tokenColumns} |`,
      "| --- | ---: | ---: | ---: | ---: | ---: |",
      tokenStats("Tutor", roles.map(({ tutor }) => tutor)),
      tokenStats("Grader", roles.map(({ grader }) => grader)),
      tokenStats("Judge", roles.map(({ judge }) => judge)),
    );
  }

  if (attempts.length > 0) {
    lines.push(
      "", "### By trial", "",
      `| Case | Trial index | Status | ${tokenColumns} |`,
      "| --- | ---: | --- | ---: | ---: | ---: | ---: |",
      ...byCase.flatMap(({ id, trials }) => trials.map((trial) => `| ${id} | ${trial.index} | ${trial.status} | ${tokenFields.map((field) => trial.tokens[field]).join(" | ")} |`)),
    );
  }
  const measurements = byCase.flatMap(({ id, trials }) => trials.flatMap(({ index, measurements = [] }) =>
    measurements.map((run) => `| ${id} | ${index} | ${run.role} | ${run.model ?? "n/a"} | ${run.prompts.join(", ")} | ${run.session ?? "n/a"} | ${tokenFields.map((field) => run.tokens[field]).join(" | ")} | ${run.toolResults.map(({ name, bytes }) => `${name}: ${bytes}`).join(", ") || "—"} |`),
  ));
  if (measurements.length > 0) {
    lines.push(
      "", "### By call and role", "",
      "One row per run record, including repair turns. Tool sizes are UTF-8 bytes of the SDK tool result content (strings as-is, block arrays as JSON). Only observed results are listed. Session tracks the SDK query lifecycle, independently of cache hits.",
      "",
      `| Case | Trial index | Role | Model | Prompts | Session | ${tokenColumns} | Tool results (bytes per call) |`,
      "| --- | ---: | --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |",
      ...measurements,
    );
  }
  return `${lines.join("\n")}\n`;
}
