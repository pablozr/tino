import { useQueries } from "@tanstack/react-query";
import type { Assessment, LessonRef } from "@tino/core";
import { reviewAssessmentsResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** Avaliações dos cartões de hoje, uma consulta por aula; reconsulta a cada 3 s enquanto houver texto à espera do avaliador. */
export function useReviewAssessments(lessons: LessonRef[]) {
  return useQueries({
    queries: lessons.map(({ courseId, lessonId }) => ({
      queryKey: [...queryKeys.reviewAssessments, courseId, lessonId],
      queryFn: () =>
        getJson(`/api/reviews/assessments?courseId=${encodeURIComponent(courseId)}&lessonId=${encodeURIComponent(lessonId)}`, reviewAssessmentsResponseSchema),
      refetchInterval: (query: { state: { data?: { assessments: Assessment[] } | undefined } }) =>
        query.state.data?.assessments.some((a) => a.status === "pendente") ? 3000 : false,
    })),
  });
}
