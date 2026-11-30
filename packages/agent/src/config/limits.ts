export const DEFAULT_LIMITS = {
  session: { maxTurns: 6, timeoutMs: 120_000, maxBudgetUsd: 0.25 },
  chat: { maxToolRounds: 12, turnTimeoutMs: 600_000, idleCloseMs: 300_000, perMessage: { author_lesson: 3, author_course: 1 } as Record<string, number> },
  author: { maxTurns: 4, timeoutMs: 240_000, maxBudgetUsd: 1.5, repairAttempts: 1 },
  judge: { maxTurns: 4, timeoutMs: 90_000, maxBudgetUsd: 0.3 },
};

export type Limits = typeof DEFAULT_LIMITS;

/** Teto por chamada do servidor de ferramentas: autoria inteira, com o reparo, mais folga. */
export function authorToolTimeoutMs(limits: Limits): number {
  return limits.author.timeoutMs * (1 + limits.author.repairAttempts) + 30_000;
}
