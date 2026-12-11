import { useQueryClient } from "@tanstack/react-query";
import type { SelectorEngineId } from "@tino/core";
import { enginesResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { useEngines } from "../tutor/useEngines.ts";
import { loginState } from "./providers.ts";

/**
 * Lê o login de novo no servidor, sem o cache de 5 s (card 249), e atualiza a consulta que as telas leem.
 * Sem resposta, devolve `data` vazio: a tela mostra o login como não confirmado.
 */
export async function checkFresh(queryClient: Pick<ReturnType<typeof useQueryClient>, "setQueryData">) {
  try {
    const data = await getJson("/api/engines?fresh=1", enginesResponseSchema);
    queryClient.setQueryData(queryKeys.engines, data);
    return { data };
  } catch {
    return { data: undefined };
  }
}

/**
 * Login de um provedor como o servidor informa (Codex no card 223, Claude no card 227), compartilhado entre
 * Configurações > Provedores e a conversa (card 216): as telas leem a mesma consulta de GET /api/engines.
 * Conferir de novo pede a lista sem cache; o tino não lê credencial nem faz login.
 */
export function useProviderLogin(provider: SelectorEngineId, enabled: boolean) {
  const queryClient = useQueryClient();
  const engines = useEngines(enabled);
  const list = engines.data?.engines;
  // Sem resposta do servidor, o estado fica neutro, como um login que não deu para confirmar.
  const state = list ? loginState(list, provider) : engines.isError ? "desconhecido" : "conferindo";
  return { state, engines: list, check: () => checkFresh(queryClient) };
}
