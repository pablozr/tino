import { useQuery } from "@tanstack/react-query";
import type { LessonRef } from "@tino/core";
import { reviewAssessmentsResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** Avaliações dos cartões de hoje; reconsulta a cada 3 s enquanto houver texto à espera do avaliador. */
export function useReviewAssessments({ courseId, lessonId }: LessonRef) {
  return useQuery({
    queryKey: [...queryKeys.reviewAssessments, courseId, lessonId],
    queryFn: () =>
      getJson(`/api/reviews/assessments?courseId=${encodeURIComponent(courseId)}&lessonId=${encodeURIComponent(lessonId)}`, reviewAssessmentsResponseSchema),
    refetchInterval: (query) => (query.state.data?.assessments.some((a) => a.status === "pendente") ? 3000 : false),
  });
}
