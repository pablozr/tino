export const DEFAULT_LIMITS = {
  session: { maxTurns: 6, timeoutMs: 120_000, maxBudgetUsd: 0.25 },
  chat: { maxToolRounds: 12, turnTimeoutMs: 1_500_000, idleCloseMs: 300_000, perMessage: { author_lesson: 3, fix_lesson: 4, author_course: 1, discover_topics: 1, save_interest: 2, update_saved: 3 } as Record<string, number> },
  /**
   * Em 18 aulas em passos medidas, a primeira escrita levou 3min40 na mediana e 6min50 na mais longa que terminou; duas estouraram o prazo.
   * O reenvio inteiro levou de 1min20 a 2min50. `repairTimeoutMs` vale para o reparo todo: a correção por campo e o reenvio.
   */
  author: { maxTurns: 4, timeoutMs: 720_000, repairTimeoutMs: 360_000, maxBudgetUsd: 2.0, repairAttempts: 1 },
  /** Aula com fontes: mais turnos para buscar e ler antes de escrever. */
  sourcedAuthor: { maxTurns: 16, timeoutMs: 900_000, repairTimeoutMs: 360_000, maxBudgetUsd: 2.5, repairAttempts: 1 },
  research: { maxTurns: 30, timeoutMs: 270_000, repairTimeoutMs: 270_000, maxBudgetUsd: 1.0, repairAttempts: 1 },
  grader: { maxTurns: 3, timeoutMs: 120_000, repairTimeoutMs: 120_000, maxBudgetUsd: 0.4, repairAttempts: 1 },
  judge: { maxTurns: 4, timeoutMs: 90_000, maxBudgetUsd: 0.3 },
};

export type Limits = typeof DEFAULT_LIMITS;

/** Teto por chamada do servidor de ferramentas: a mais longa entre autoria, com e sem fontes, e pesquisa, com o reparo, mais folga. */
export function toolServerTimeoutMs(limits: Limits): number {
  const withRepair = (l: { timeoutMs: number; repairTimeoutMs: number; repairAttempts: number }) => l.timeoutMs + l.repairTimeoutMs * l.repairAttempts;
  return Math.max(withRepair(limits.author), withRepair(limits.sourcedAuthor), withRepair(limits.research)) + 30_000;
}
