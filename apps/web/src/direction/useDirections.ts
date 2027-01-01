import { useQuery, useQueryClient } from "@tanstack/react-query";
import { directionsResponseSchema, routineResponseSchema } from "@tino/core/api/response.schema.ts";
import { useSyncExternalStore } from "react";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { getDirectionRun, subscribeDirectionRun } from "./direction-run.ts";

export function useDirections() {
  return useQuery({ queryKey: queryKeys.directions, queryFn: () => getJson("/api/directions", directionsResponseSchema) });
}

export function useRoutine() {
  return useQuery({ queryKey: queryKeys.routine, queryFn: () => getJson("/api/routine", routineResponseSchema) });
}

/** As perguntas abertas e a pesquisa ou escolha em andamento, que continuam ao sair da tela. */
export function useDirectionRun() {
  return { ...useSyncExternalStore(subscribeDirectionRun, getDirectionRun, getDirectionRun), queryClient: useQueryClient() };
}
