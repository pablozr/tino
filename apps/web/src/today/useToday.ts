import { useMutation, useQuery } from "@tanstack/react-query";
import type { ItemStatus, ItemStatusRequest } from "@tino/core";
import { todayResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson, postJson } from "../api/client.ts";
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
  const today = useQuery({ queryKey: queryKeys.today, queryFn: () => getJson("/api/today", todayResponseSchema) });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ItemStatus }) => {
      const body: ItemStatusRequest = { status };
      return postJson(`/api/today/items/${encodeURIComponent(id)}/status`, body);
    },
  });
  return { today, setStatus };
}
