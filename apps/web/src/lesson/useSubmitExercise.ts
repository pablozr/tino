import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LessonRef, LessonResponse, SubmitExerciseRequest } from "@tino/core";
import { submitExerciseResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useSubmitExercise(ref: LessonRef) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answer: SubmitExerciseRequest) =>
      postForJson(`/api/courses/${ref.courseId}/lessons/${ref.lessonId}/exercise`, answer, submitExerciseResponseSchema),
    onSuccess: (data) =>
      queryClient.setQueryData<LessonResponse>([...queryKeys.lesson, ref.courseId, ref.lessonId], (old) => old && { ...old, exerciseResult: data }),
  });
}
