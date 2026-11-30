import { useMutation } from "@tanstack/react-query";
import type { LessonRef, RevealRequest } from "@tino/core";
import { revealResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";

export function useReveal(ref: LessonRef) {
  return useMutation({
    mutationFn: (answer: RevealRequest) =>
      postForJson(`/api/courses/${ref.courseId}/lessons/${ref.lessonId}/reveal`, answer, revealResponseSchema),
  });
}
