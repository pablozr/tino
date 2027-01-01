import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AnswerCardRequest, AnswerCardResponse } from "@tino/core";
import { answerCardResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { cardDraftKey, keepDraft } from "../tutor/draftStore.ts";

/** `onSent` roda quando o servidor grava a resposta, mesmo que o cartão já tenha saído da tela. */
export function useAnswerCard(onSent?: (result: AnswerCardResponse) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AnswerCardRequest) => postForJson("/api/reviews/answer", body, answerCardResponseSchema),
    onSuccess: (result, answered) => {
      onSent?.(result, answered);
      // Aqui, e não na tela: quem saiu antes da confirmação também não reencontra a resposta já aceita.
      keepDraft(cardDraftKey(answered, answered.cardId), "");
      return queryClient.invalidateQueries({ queryKey: queryKeys.reviewAssessments });
    },
  });
}
