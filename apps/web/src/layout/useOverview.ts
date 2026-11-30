import { useQuery } from "@tanstack/react-query";
import { overviewResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useOverview() {
  return useQuery({ queryKey: queryKeys.overview, queryFn: () => getJson("/api/overview", overviewResponseSchema) });
}
