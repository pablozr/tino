import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LessonRef, LessonResponse, SubmitExerciseRequest } from "@tino/core";
import { submitExerciseResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { keepDraft } from "../tutor/draftStore.ts";

export function useSubmitExercise(ref: LessonRef) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answer: SubmitExerciseRequest) =>
      postForJson(`/api/courses/${ref.courseId}/lessons/${ref.lessonId}/exercise`, answer, submitExerciseResponseSchema),
    // Aqui, e não no mutate(): vale mesmo se o aluno sair da aula antes de a resposta chegar.
    onSuccess: (data) => {
      keepDraft(`exercise:${ref.courseId}/${ref.lessonId}`, "");
      keepDraft(`exercise:${ref.courseId}/${ref.lessonId}/option`, "");
      keepDraft(`exercise:${ref.courseId}/${ref.lessonId}/unknown`, "");
      queryClient.setQueryData<LessonResponse>([...queryKeys.lesson, ref.courseId, ref.lessonId], (old) => old && { ...old, exerciseResult: data });
    },
  });
}
