import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DirectionsResponse } from "@tino/core";
import { directionsResponseSchema, routineResponseSchema } from "@tino/core/api/response.schema.ts";
import { useEffect, useSyncExternalStore } from "react";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { runningPollMs } from "../tutor/useConversation.ts";
import { dropLostRun, getDirectionRun, settleSent, subscribeDirectionRun } from "./direction-run.ts";

const isChoosing = (data: DirectionsResponse | undefined) => data?.run?.kind === "choose" && data.run.state === "running";

/** Acabou uma escolha que esta janela só acompanha: o passo e a aula 1 chegam antes, para a tela não mostrar o de antes dela. */
async function loadDirections(client: QueryClient) {
  const wasChoosing = isChoosing(client.getQueryData(queryKeys.directions));
  const data = await getJson("/api/directions", directionsResponseSchema);
  if (wasChoosing && !isChoosing(data)) await Promise.all([queryKeys.preparation, queryKeys.today, queryKeys.overview].map((queryKey) => client.invalidateQueries({ queryKey })));
  return data;
}

export function useDirections() {
  return useQuery({ queryKey: queryKeys.directions, queryFn: ({ client }) => loadDirections(client), refetchInterval: ({ state }) => (state.data?.run?.state === "running" ? runningPollMs : false) });
}

export function useRoutine() {
  return useQuery({ queryKey: queryKeys.routine, queryFn: () => getJson("/api/routine", routineResponseSchema) });
}

/** As perguntas abertas e a pesquisa ou escolha em andamento: a pedida nesta janela ou a que segue no servidor. */
export function useDirectionRun() {
  const { form, run: local, sent, interrupted } = useSyncExternalStore(subscribeDirectionRun, getDirectionRun, getDirectionRun);
  const { data } = useDirections();
  const saved = data?.run;
  const queryClient = useQueryClient();
  const outdated = local?.state === "failed" && saved?.state === "running";
  useEffect(() => {
    if (outdated) dropLostRun();
  }, [outdated]);
  const settled = sent !== null && !local && data !== undefined && !saved;
  const latest = data?.latest?.name ?? null;
  useEffect(() => {
    if (settled) settleSent(latest);
  }, [settled, latest]);
  const shown = outdated ? null : local;
  return { form, interrupted, run: shown ?? saved ?? null, queryClient };
}
