import type { EvalCase } from "@tino/core";

/** Casos da execução: `--case` escolhe por id; senão `smoke` pega os marcados, `full` todos e as demais suítes pelo nome. */
export function selectCases(all: EvalCase[], config: { suite: string; cases: string[] }): EvalCase[] {
  if (config.cases.length > 0) {
    const unknown = config.cases.filter((id) => !all.some((kase) => kase.id === id));
    if (unknown.length > 0) throw new Error(`Caso(s) inexistente(s): ${unknown.join(", ")}`);
    return all.filter((kase) => config.cases.includes(kase.id));
  }
  if (config.suite === "full") return all;
  if (config.suite === "smoke") return all.filter((kase) => kase.smoke);
  if (config.suite === "judge-calibration") return [];
  return all.filter((kase) => kase.suite === config.suite);
}

/**
 * Chamadas previstas. Por caso: `trials × (1 + authorCalls)` do orientador e `trials × rubricas` do juiz.
 * O máximo conta cada chamada de autoria com um reparo (`authorCalls × 2`).
 */
export function planBudget(cases: EvalCase[], trials: number) {
  let subject = 0;
  let subjectMax = 0;
  let judge = 0;
  for (const kase of cases) {
    const author = kase.budget?.authorCalls ?? 0;
    subject += trials * (1 + author);
    subjectMax += trials * (1 + author * 2);
    judge += trials * kase.expect.judge.length;
  }
  return { subject, judge, nominal: subject + judge, maximum: subjectMax + judge };
}
