import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ItemStatus, ItemStatusRequest } from "@tino/core";
import { todayResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson, postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useToday() {
  const queryClient = useQueryClient();
  const today = useQuery({ queryKey: queryKeys.today, queryFn: () => getJson("/api/today", todayResponseSchema) });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ItemStatus }) => {
      const body: ItemStatusRequest = { status };
      return postJson(`/api/today/items/${encodeURIComponent(id)}/status`, body);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.today }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overview }),
      ]),
  });
  return { today, setStatus };
}
