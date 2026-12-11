import { useQuery } from "@tanstack/react-query";
import { enginesResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** Provedores e se o Codex está instalado (card 217). Só é pedido com a flag `enginePicker` ligada. */
export function useEngines(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.engines, queryFn: () => getJson("/api/engines", enginesResponseSchema), enabled });
}
