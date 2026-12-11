import type { SERVER_STATES } from "../server/server-supervisor";

/** O web lê `?server=port-busy` e mostra o aviso de porta ocupada, mesmo quando quem está na porta responde. */
const FLAG = "server";
const PORT_BUSY = "port-busy";

/**
 * A URL que a janela deve ter para o estado do servidor, ou `null` se a atual já serve.
 * Em `port-busy` o parâmetro entra; só sai quando o servidor volta (`ready` ou `reused`), não durante a nova tentativa.
 */
export function urlForServerState(current: string, state: (typeof SERVER_STATES)[number]): string | null {
  const url = new URL(current);
  const flagged = url.searchParams.get(FLAG) === PORT_BUSY;
  if (state === "port-busy" && !flagged) {
    url.searchParams.set(FLAG, PORT_BUSY);
    return url.toString();
  }
  if ((state === "ready" || state === "reused") && flagged) {
    url.searchParams.delete(FLAG);
    return url.toString();
  }
  return null;
}
