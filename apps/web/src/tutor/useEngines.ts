import { useQuery } from "@tanstack/react-query";
import { enginesResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** Catálogo de provedores com disponibilidade e estado de login. */
export function useEngines(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.engines, queryFn: () => getJson("/api/engines", enginesResponseSchema), enabled });
}
