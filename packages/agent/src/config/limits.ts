export const DEFAULT_LIMITS = {
  session: { maxTurns: 6, timeoutMs: 120_000, maxBudgetUsd: 0.25 },
  chat: { maxToolRounds: 12, turnTimeoutMs: 1_200_000, idleCloseMs: 300_000, perMessage: { author_lesson: 3, fix_lesson: 4, author_course: 1, discover_topics: 1, save_interest: 2, update_saved: 3 } as Record<string, number> },
  /** Uma aula em passos leva de 3 a 5 minutos para ser escrita; o prazo vale para a aula e, de novo, para o reparo. */
  author: { maxTurns: 4, timeoutMs: 480_000, maxBudgetUsd: 2.0, repairAttempts: 1 },
  /** Aula com fontes: mais turnos para buscar e ler antes de escrever. */
  sourcedAuthor: { maxTurns: 16, timeoutMs: 480_000, maxBudgetUsd: 2.5, repairAttempts: 1 },
  research: { maxTurns: 30, timeoutMs: 270_000, maxBudgetUsd: 1.0, repairAttempts: 1 },
  grader: { maxTurns: 3, timeoutMs: 120_000, maxBudgetUsd: 0.4, repairAttempts: 1 },
  judge: { maxTurns: 4, timeoutMs: 90_000, maxBudgetUsd: 0.3 },
};

export type Limits = typeof DEFAULT_LIMITS;

/** Teto por chamada do servidor de ferramentas: a mais longa entre autoria, com e sem fontes, e pesquisa, com o reparo, mais folga. */
export function toolServerTimeoutMs(limits: Limits): number {
  const withRepair = (l: { timeoutMs: number; repairAttempts: number }) => l.timeoutMs * (1 + l.repairAttempts);
  return Math.max(withRepair(limits.author), withRepair(limits.sourcedAuthor), withRepair(limits.research)) + 30_000;
}
