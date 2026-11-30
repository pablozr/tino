import type { IndexPort, SessionDaySummary } from "@tino/core";

/** Índice falso: só `history` devolve algo; o resto dos testes de servidor não o usa. */
export function createFakeIndex(sessions: SessionDaySummary[] = []): IndexPort {
  const unused = () => {
    throw new Error("não usado neste teste");
  };
  return {
    sync: unused,
    rebuild: unused,
    markDirty: () => {},
    history: async () => ({ sessions }),
    search: unused,
    conceptGraph: unused,
    status: () => ({ state: "ready", documents: 0, lastSyncAt: null, error: null }),
    close: () => {},
  };
}
