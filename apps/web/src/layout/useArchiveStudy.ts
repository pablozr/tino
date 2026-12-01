import type { ArchiveCourseRequest } from "@tino/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useArchiveStudy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { courseId: string } & ArchiveCourseRequest) =>
      postJson(`/api/courses/${input.courseId}/archive`, { archived: input.archived } satisfies ArchiveCourseRequest),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.overview }),
  });
}
