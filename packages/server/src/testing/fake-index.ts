import type { IndexPort, RecurringMistake, RecurringMistakesQuery, SessionDaySummary } from "@tino/core";

/** Índice falso: `history` e `recurringMistakes` devolvem o que o teste passou; os conceitos voltam vazios e o resto dos testes de servidor não o usa. */
export function createFakeIndex(sessions: SessionDaySummary[] = [], mistakes: RecurringMistake[] = []): IndexPort & { mistakeQueries: RecurringMistakesQuery[] } {
  const mistakeQueries: RecurringMistakesQuery[] = [];
  const unused = () => {
    throw new Error("não usado neste teste");
  };
  return {
    sync: unused,
    rebuild: unused,
    markDirty: () => {},
    history: async () => ({ sessions }),
    search: unused,
    conceptPrerequisites: async () => [],
    recurringMistakes: async (query) => {
      mistakeQueries.push(query);
      return mistakes;
    },
    status: () => ({ state: "ready", documents: 0, lastSyncAt: null, error: null }),
    close: () => {},
    mistakeQueries,
  };
}
