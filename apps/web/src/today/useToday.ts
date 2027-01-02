import { useQuery } from "@tanstack/react-query";
import { todayResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** O passo que cabe em 10 minutos; só é pedido com `enabled`. A chave começa pela de hoje e expira junto com ela. */
export function useShortStep(enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.today, "short"],
    queryFn: async () => (await getJson("/api/today?minutes=10", todayResponseSchema)).shortStep ?? null,
    enabled,
  });
}

export function useToday() {
  return { today: useQuery({ queryKey: queryKeys.today, queryFn: () => getJson("/api/today", todayResponseSchema) }) };
}
