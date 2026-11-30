import { useQuery } from "@tanstack/react-query";
import type { OverviewResponse } from "@tino/core";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useOverview() {
  return useQuery({ queryKey: queryKeys.overview, queryFn: () => getJson<OverviewResponse>("/api/overview") });
}
