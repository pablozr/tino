import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AnswerCardRequest } from "@tino/core";
import { answerCardResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useAnswerCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AnswerCardRequest) => postForJson("/api/reviews/answer", body, answerCardResponseSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.reviewAssessments }),
  });
}
