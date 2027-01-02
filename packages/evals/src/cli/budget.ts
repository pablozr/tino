import type { EvalCase } from "@tino/core";
import { SUBAGENT_RUBRICS } from "../replay/subagent-recording.ts";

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
 * Casos com `chatTimeline` contam cada turno da conversa no lugar da chamada única.
 * O máximo conta cada chamada de autoria ou de pesquisa com um reparo (`× 2`). No modo `grade` a chamada do corretor é uma só e o reparo roda na mesma sessão: máximo `× 2`; no modo `map` é a chamada do autor do mapa, também com no máximo um reparo, e no `direction` é a pesquisa de rumo, igual.
 * Em `replayable` (ids de casos com saída de autor e pesquisa gravada), as chamadas dos subagentes e as rubricas do conteúdo gravado não contam.
 * Com `adaptive`, `minimum` conta uma tentativa por caso não crítico (o melhor caso); `nominal` e `maximum` seguem o pior caso, com todas as tentativas.
 */
export function planBudget(cases: EvalCase[], trials: number, opts: { adaptive?: boolean; replayable?: ReadonlySet<string> } = {}) {
  let minimum = 0;
  let subject = 0;
  let subjectMax = 0;
  let judge = 0;
  for (const kase of cases) {
    const replayed = opts.replayable?.has(kase.id) === true;
    const structured = replayed ? 0 : (kase.budget?.authorCalls ?? 0) + (kase.budget?.researchCalls ?? 0);
    const rubrics = replayed ? kase.expect.judge.filter((entry) => !SUBAGENT_RUBRICS.includes(entry.rubric)).length : kase.expect.judge.length;
    const least = opts.adaptive && !kase.critical ? 1 : trials;
    const turns = kase.chatTimeline?.length ?? 1;
    minimum += least * (turns + structured + rubrics);
    subject += trials * (turns + structured);
    subjectMax += trials * (kase.mode === "grade" || kase.mode === "map" || kase.mode === "direction" ? 2 : turns + structured * 2);
    judge += trials * rubrics;
  }
  return { minimum, subject, judge, nominal: subject + judge, maximum: subjectMax + judge };
}
