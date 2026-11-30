import { useMutation } from "@tanstack/react-query";
import type { LessonRef } from "@tino/core";
import { postJson } from "../api/client.ts";

export function useCompleteLesson() {
  return useMutation({
    mutationFn: (ref: LessonRef) => postJson("/api/progress/lessons", ref),
  });
}
