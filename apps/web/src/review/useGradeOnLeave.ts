import { useMutation } from "@tanstack/react-query";
import type { AnswerCardResponse } from "@tino/core";
import { gradeReviewsResponseSchema } from "@tino/core/api/response.schema.ts";
import { useEffect, useRef } from "react";
import { postForJson } from "../api/client.ts";

/** O pedido de correção. A chave deixa qualquer tela saber que ele está em andamento, mesmo feito por outra. */
export const gradeReviews = { mutationKey: ["grade-reviews"], mutationFn: () => postForJson("/api/reviews/grade", {}, gradeReviewsResponseSchema) };

/**
 * Pede a correção dos textos respondidos nesta revisão quando ela acaba (`finished`) ou quando a pessoa sai no meio.
 * O servidor só corrige sozinho quando o dia fica sem cartão, o que a revisão curta ou interrompida não faz.
 * Sem resposta dada aqui não há pedido: abrir a tela nunca chama o avaliador. Falha fica para "Corrigir agora".
 */
export function useGradeOnLeave(finished: boolean): (result: AnswerCardResponse) => void {
  const state = useRef({ owed: false, left: false });
  const { mutate } = useMutation(gradeReviews);

  function grade() {
    if (!state.current.owed) return;
    state.current.owed = false;
    mutate();
  }

  useEffect(() => {
    state.current.left = false;
    return () => {
      state.current.left = true;
      grade();
    };
  }, []);
  useEffect(() => {
    if (finished) grade();
  }, [finished]);

  return (result) => {
    if (result.assessment.status !== "pendente") return;
    state.current.owed = true;
    // A resposta foi gravada depois que a pessoa já saiu.
    if (state.current.left) grade();
  };
}
