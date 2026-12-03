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
 * Chamadas previstas. Por caso: `trials × (1 + authorCalls + researchCalls)` do orientador e `trials × rubricas` do juiz.
 * O máximo conta cada chamada de autoria ou de pesquisa com um reparo (`× 2`). No modo `grade` a chamada do corretor é uma só e o reparo roda na mesma sessão: máximo `× 2`.
 * Com `adaptive`, `minimum` conta uma tentativa por caso não crítico (o melhor caso); `nominal` e `maximum` seguem o pior caso, com todas as tentativas.
 */
export function planBudget(cases: EvalCase[], trials: number, opts: { adaptive?: boolean } = {}) {
  let minimum = 0;
  let subject = 0;
  let subjectMax = 0;
  let judge = 0;
  for (const kase of cases) {
    const structured = (kase.budget?.authorCalls ?? 0) + (kase.budget?.researchCalls ?? 0);
    const least = opts.adaptive && !kase.critical ? 1 : trials;
    minimum += least * (1 + structured + kase.expect.judge.length);
    subject += trials * (1 + structured);
    subjectMax += trials * (kase.mode === "grade" ? 2 : 1 + structured * 2);
    judge += trials * kase.expect.judge.length;
  }
  return { minimum, subject, judge, nominal: subject + judge, maximum: subjectMax + judge };
}
