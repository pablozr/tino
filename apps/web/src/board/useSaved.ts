import { useMutation, useQueryClient } from "@tanstack/react-query";
import { savedResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson, postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useSaveInterest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => postForJson("/api/saved", { text }, savedResponseSchema),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.board }), queryClient.invalidateQueries({ queryKey: queryKeys.overview })]),
  });
}

export function useDiscardSaved() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => postJson(`/api/saved/${id}/discard`, {}),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.board }), queryClient.invalidateQueries({ queryKey: queryKeys.overview })]),
  });
}
