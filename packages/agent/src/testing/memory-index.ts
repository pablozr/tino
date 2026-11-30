import type { IndexPort, SearchHit, StudyHistory } from "@tino/core";

/** Índice falso: devolve os `hits` dados, ou lança como o índice degradado. */
export function createMemoryIndex(opts: { hits?: SearchHit[]; history?: StudyHistory; degraded?: boolean } = {}): IndexPort {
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
    conceptGraph: async () => ({ concepts: [], edges: [] }),
    status: () => ({ state: opts.degraded ? "degraded" : "ready", documents: 0, lastSyncAt: null, error: null }),
    close: () => {},
  };
}
