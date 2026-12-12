import { useQuery } from "@tanstack/react-query";
import { enginesResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** Catálogo e login dos provedores, compartilhados entre a conversa e Configurações. */
export function useEngines(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.engines, queryFn: () => getJson("/api/engines", enginesResponseSchema), enabled });
}
