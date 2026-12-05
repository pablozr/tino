import type { ConceptPrerequisite, IndexPort, RecurringMistake, SearchHit, StudyHistory } from "@tino/core";

/** Índice falso: devolve o que recebe; degradado, `search` lança e as consultas de conceitos e erros voltam vazias. */
export function createMemoryIndex(opts: { hits?: SearchHit[]; history?: StudyHistory; degraded?: boolean; prerequisites?: ConceptPrerequisite[]; mistakes?: RecurringMistake[] } = {}): IndexPort {
  const report = { scanned: 0, added: 0, updated: 0, removed: 0, invalid: 0, durationMs: 0 };
  return {
    sync: async () => report,
    rebuild: async () => report,
    markDirty: () => {},
    history: async () => opts.history ?? { sessions: [] },
    async search() {
      if (opts.degraded) throw new Error("índice degradado");
      return opts.hits ?? [];
    },
    conceptPrerequisites: async (conceptIds) => (opts.degraded ? [] : (opts.prerequisites ?? []).filter((p) => conceptIds.includes(p.conceptId))),
    recurringMistakes: async () => (opts.degraded ? [] : (opts.mistakes ?? [])),
    status: () => ({ state: opts.degraded ? "degraded" : "ready", documents: 0, lastSyncAt: null, error: null }),
    close: () => {},
  };
}
