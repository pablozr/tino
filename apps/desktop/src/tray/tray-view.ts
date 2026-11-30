import type { SERVER_STATES } from "../server/server-supervisor";

/** O que a bandeja mostra para cada estado do servidor. */
export function trayView(state: (typeof SERVER_STATES)[number]): { tooltip: string; canRetry: boolean } {
  const down = state === "crashed" || state === "port-busy";
  return { tooltip: down ? "Tino · servidor parado" : "Tino", canRetry: down };
}
