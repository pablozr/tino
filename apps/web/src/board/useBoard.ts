import { useQuery } from "@tanstack/react-query";
import { boardResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useBoard() {
  return useQuery({ queryKey: queryKeys.board, queryFn: () => getJson("/api/board", boardResponseSchema) });
}
