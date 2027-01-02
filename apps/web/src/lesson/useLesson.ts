import { useQuery } from "@tanstack/react-query";
import { lessonResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useLesson(courseId: string, lessonId: string, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.lesson, courseId, lessonId],
    queryFn: () => getJson(`/api/courses/${courseId}/lessons/${lessonId}`, lessonResponseSchema),
    enabled,
  });
}
