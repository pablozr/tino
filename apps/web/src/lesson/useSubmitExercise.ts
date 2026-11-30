import { useMutation } from "@tanstack/react-query";
import type { LessonRef, SubmitExerciseRequest } from "@tino/core";
import { submitExerciseResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";

export function useSubmitExercise(ref: LessonRef) {
  return useMutation({
    mutationFn: (answer: SubmitExerciseRequest) =>
      postForJson(`/api/courses/${ref.courseId}/lessons/${ref.lessonId}/exercise`, answer, submitExerciseResponseSchema),
  });
}
