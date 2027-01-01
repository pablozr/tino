import { useQuery } from "@tanstack/react-query";
import { evidenceResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useEvidence(courseId: string) {
  return useQuery({
    queryKey: [...queryKeys.evidence, courseId],
    queryFn: () => getJson(`/api/courses/${courseId}/evidence`, evidenceResponseSchema),
  });
}
