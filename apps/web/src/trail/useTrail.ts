import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { trailResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson, postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useTrail(courseId: string) {
  return useQuery({
    queryKey: [...queryKeys.trail, courseId],
    queryFn: () => getJson(`/api/courses/${courseId}/trail`, trailResponseSchema),
  });
}

export function useBuildTrail(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => postJson(`/api/courses/${courseId}/trail/build`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.trail }),
  });
}
