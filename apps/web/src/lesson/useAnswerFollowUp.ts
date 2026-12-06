import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FollowUpRequest, LessonRef, LessonResponse } from "@tino/core";
import { followUpResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useAnswerFollowUp(ref: LessonRef) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: FollowUpRequest) =>
      postForJson(`/api/courses/${ref.courseId}/lessons/${ref.lessonId}/exercise/follow-up`, body, followUpResponseSchema),
    onSuccess: (data) =>
      queryClient.setQueryData<LessonResponse>([...queryKeys.lesson, ref.courseId, ref.lessonId], (old) => old && { ...old, exerciseResult: data }),
  });
}
