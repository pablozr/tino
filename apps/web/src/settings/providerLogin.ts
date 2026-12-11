import type { SelectorEngineId } from "@tino/core";
import { useEngines } from "../tutor/useEngines.ts";
import { loginState } from "./providers.ts";

/**
 * Login de um provedor como o servidor informa (Codex no card 223, Claude no card 227), compartilhado entre
 * Configurações > Provedores e a conversa (card 216): as telas leem a mesma consulta de GET /api/engines.
 * Conferir de novo só pede a lista outra vez; o tino não lê credencial nem faz login.
 */
export function useProviderLogin(provider: SelectorEngineId, enabled: boolean) {
  const engines = useEngines(enabled);
  const list = engines.data?.engines;
  // Sem resposta do servidor, o estado fica neutro, como um login que não deu para confirmar.
  const state = list ? loginState(list, provider) : engines.isError ? "desconhecido" : "conferindo";
  return { state, engines: list, check: () => engines.refetch() };
}
