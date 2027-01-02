import { useQuery, useQueryClient } from "@tanstack/react-query";
import { directionsResponseSchema, routineResponseSchema } from "@tino/core/api/response.schema.ts";
import { useEffect, useSyncExternalStore } from "react";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { runningPollMs } from "../tutor/useConversation.ts";
import { dropLostRun, getDirectionRun, settleSent, subscribeDirectionRun } from "./direction-run.ts";

export function useDirections() {
  return useQuery({ queryKey: queryKeys.directions, queryFn: () => getJson("/api/directions", directionsResponseSchema), refetchInterval: ({ state }) => (state.data?.run?.state === "running" ? runningPollMs : false) });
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
  // A escolha que esta janela só acompanha acabou: o servidor encadeou a aula 1, e a consulta dela é de antes.
  const choosing = saved?.kind === "choose" && saved.state === "running";
  useEffect(() => {
    if (choosing) return () => void queryClient.invalidateQueries({ queryKey: queryKeys.preparation });
  }, [choosing, queryClient]);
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
