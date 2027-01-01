import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AnswerCardRequest, AnswerCardResponse } from "@tino/core";
import { answerCardResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** `onSent` roda quando o servidor grava a resposta, mesmo que o cartão já tenha saído da tela. */
export function useAnswerCard(onSent?: (result: AnswerCardResponse) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AnswerCardRequest) => postForJson("/api/reviews/answer", body, answerCardResponseSchema),
    onSuccess: (result) => {
      onSent?.(result);
      return queryClient.invalidateQueries({ queryKey: queryKeys.reviewAssessments });
    },
  });
}
