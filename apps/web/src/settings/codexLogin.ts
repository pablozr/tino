import { useEngines } from "../tutor/useEngines.ts";
import { codexState } from "./providers.ts";

/**
 * Login do Codex como o servidor informa (card 223), compartilhado entre Configurações > Provedores e a
 * conversa (card 216): as duas telas leem a mesma consulta de GET /api/engines. Conferir de novo só pede a lista
 * outra vez; o tino não lê credencial nem faz login.
 */
export function useCodexLogin(enabled: boolean) {
  const engines = useEngines(enabled);
  const list = engines.data?.engines;
  // Sem resposta do servidor, o estado fica neutro, como um login que não deu para confirmar.
  const state = list ? codexState(list) : engines.isError ? "desconhecido" : "conferindo";
  return { state, engines: list, check: () => engines.refetch() };
}
