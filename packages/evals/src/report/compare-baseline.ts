import type { EvalBaseline, EvalReport } from "@tino/core";

type CaseResult = Pick<EvalReport["cases"][number], "id" | "passRate" | "critical" | "trials">;

/**
 * Regressão: falha de corretor crítico em qualquer tentativa, ou taxa de aprovação abaixo de `baseline - tolerance`.
 * Tentativas `errored` e `skipped` não contam como falha de corretor: são problema de infraestrutura.
 */
export function compareBaseline(cases: CaseResult[], baseline: EvalBaseline | null, tolerance: number) {
  const regressions: { caseId: string; from: number; to: number }[] = [];
  const improvements: { caseId: string; from: number; to: number }[] = [];
  const criticalFailures: { caseId: string; grader: string }[] = [];
  for (const kase of cases) {
    for (const trial of kase.trials.filter((t) => t.status === "passed" || t.status === "failed")) {
      for (const grader of trial.graders.filter((g) => g.critical && !g.pass)) {
        if (!criticalFailures.some((f) => f.caseId === kase.id && f.grader === grader.name)) criticalFailures.push({ caseId: kase.id, grader: grader.name });
      }
    }
    const before = baseline?.cases[kase.id]?.passRate;
    if (before === undefined || kase.trials.every((t) => t.status === "skipped")) continue;
    if (kase.passRate < before - tolerance) regressions.push({ caseId: kase.id, from: before, to: kase.passRate });
    else if (kase.passRate > before) improvements.push({ caseId: kase.id, from: before, to: kase.passRate });
  }
  return { regressions, improvements, criticalFailures };
}
