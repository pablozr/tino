import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LessonRef } from "@tino/core";
import { postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useCompleteLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ref: LessonRef) => postJson("/api/progress/lessons", ref),
    onSuccess: () =>
      Promise.all(
        [queryKeys.today, queryKeys.overview, queryKeys.lesson, queryKeys.board].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}
