import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TrailResponse } from "@tino/core";
import { trailResponseSchema } from "@tino/core/api/response.schema.ts";
import { ApiError, getJson, postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { runningPollMs } from "../tutor/useConversation.ts";

export function useTrail(courseId: string) {
  return useQuery({
    queryKey: [...queryKeys.trail, courseId],
    queryFn: () => getJson(`/api/courses/${courseId}/trail`, trailResponseSchema),
    refetchInterval: ({ state }) => (state.data?.build?.state === "running" ? runningPollMs : false),
  });
}

/** Pede e cancela a montagem do mapa. Quem diz se ela roda é o servidor, na trilha; aqui só o pedido desta janela. */
export function useBuildTrail(courseId: string) {
  const queryClient = useQueryClient();
  const queryKey = [...queryKeys.trail, courseId];
  const request = useMutation({
    mutationFn: () => postJson(`/api/courses/${courseId}/trail/build`, {}),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.trail }),
  });
  return {
    start: () => request.mutate(),
    pending: request.isPending,
    /** O pedido falhou sem o servidor guardar o motivo (conexão perdida). Recusa por já estar montando não é falha. */
    failed: request.isError && !(request.error instanceof ApiError && request.error.code === "conflict"),
    async cancel() {
      request.reset();
      // Uma consulta já a caminho traria de volta o que acabou de sair.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<TrailResponse>(queryKey, (data) => data && { ...data, build: undefined });
      await postJson(`/api/courses/${courseId}/trail/build/stop`, {}).catch(() => {});
      await queryClient.invalidateQueries({ queryKey: queryKeys.trail });
    },
  };
}
