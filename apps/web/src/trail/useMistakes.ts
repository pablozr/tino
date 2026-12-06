import { useQuery } from "@tanstack/react-query";
import { mistakesResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useMistakes(courseId: string) {
  return useQuery({
    queryKey: [...queryKeys.mistakes, courseId],
    queryFn: () => getJson(`/api/courses/${courseId}/mistakes`, mistakesResponseSchema),
  });
}
