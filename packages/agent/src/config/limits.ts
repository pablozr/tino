export const DEFAULT_LIMITS = {
  session: { maxTurns: 6, timeoutMs: 120_000, maxBudgetUsd: 0.25 },
  chat: { maxToolRounds: 12, turnTimeoutMs: 1_500_000, idleCloseMs: 300_000, perMessage: { author_lesson: 3, fix_lesson: 4, author_course: 1, discover_topics: 1, save_interest: 2, update_saved: 3 } as Record<string, number> },
  /**
   * Em 18 aulas em passos medidas, a primeira escrita levou 3min40 na mediana e 6min50 na mais longa que terminou; duas estouraram o prazo.
   * O reenvio inteiro levou de 1min20 a 2min50. `repairTimeoutMs` vale para o reparo todo: a correção por campo e o reenvio.
   */
  author: { maxTurns: 4, timeoutMs: 720_000, repairTimeoutMs: 360_000, maxBudgetUsd: 2.0, repairAttempts: 1 },
  /**
   * Aula com fontes: mais turnos para buscar e ler antes de escrever. Em 4 aulas medidas, o primeiro rascunho levou até 6min30.
   * As aulas que saíram bem abriram 2 páginas e citaram de 2 a 3; as caras fizeram 5 buscas e 9 ou 10 páginas. Daí o limite em `web`.
   * Se ela falhar, `authorFallback` escreve sem fontes; os dois prazos somados cabem no turno do chat.
   */
  sourcedAuthor: { maxTurns: 16, timeoutMs: 480_000, repairTimeoutMs: 180_000, maxBudgetUsd: 2.5, repairAttempts: 1, web: { searches: 3, pages: 4 } },
  /** Pergunta curta que decide se a aula com fontes vale a pena. Sem resposta no prazo, o autor pesquisa. */
  sourceSignal: { maxTurns: 3, timeoutMs: 20_000, repairTimeoutMs: 0, maxBudgetUsd: 0.05, repairAttempts: 0 },
  authorFallback: { maxTurns: 4, timeoutMs: 450_000, repairTimeoutMs: 150_000, maxBudgetUsd: 2.0, repairAttempts: 1 },
  research: { maxTurns: 30, timeoutMs: 270_000, repairTimeoutMs: 270_000, maxBudgetUsd: 1.0, repairAttempts: 1 },
  grader: { maxTurns: 3, timeoutMs: 120_000, repairTimeoutMs: 120_000, maxBudgetUsd: 0.4, repairAttempts: 1 },
  judge: { maxTurns: 4, timeoutMs: 90_000, maxBudgetUsd: 0.3 },
};

export type Limits = typeof DEFAULT_LIMITS;

/** Teto por chamada do servidor de ferramentas: a mais longa entre a autoria, a autoria com fontes seguida da queda e a pesquisa, com o reparo, mais folga. */
export function toolServerTimeoutMs(limits: Limits): number {
  const withRepair = (l: { timeoutMs: number; repairTimeoutMs: number; repairAttempts: number }) => l.timeoutMs + l.repairTimeoutMs * l.repairAttempts;
  return Math.max(withRepair(limits.author), withRepair(limits.sourceSignal) + withRepair(limits.sourcedAuthor) + withRepair(limits.authorFallback), withRepair(limits.research)) + 30_000;
}
