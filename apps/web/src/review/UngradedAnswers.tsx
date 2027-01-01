import { useMutation } from "@tanstack/react-query";
import { useLayoutEffect, useRef } from "react";
import { gradeReviewsResponseSchema } from "@tino/core/api/response.schema.ts";
import { postForJson } from "../api/client.ts";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { reviewMessages } from "./messages.ts";
import styles from "./UngradedAnswers.module.css";

/**
 * Respostas de texto sem nota e o pedido de correção. A correção falha sem aviso (sem internet, sem cota) e o cartão não
 * volta à revisão enquanto espera, então a pessoa precisa de um jeito de pedir de novo. As telas se atualizam pelo aviso do vault.
 */
export function UngradedAnswers({ count }: { count: number }) {
  const t = useMessages(reviewMessages).ungraded;
  const grade = useMutation({ mutationFn: () => postForJson("/api/reviews/grade", {}, gradeReviewsResponseSchema) });
  const banner = useRef<HTMLDivElement>(null);
  // Com tudo corrigido o aviso some; se o foco estava no botão, ele vai para o título em vez de se perder.
  useLayoutEffect(() => {
    const element = banner.current;
    return () => {
      if (element?.contains(document.activeElement)) document.querySelector<HTMLElement>("main h1")?.focus();
    };
  }, []);
  const failed = grade.isError || (grade.isSuccess && grade.data.remaining > 0);
  return (
    <div ref={banner} className={styles.banner}>
      <Icon name="clock" />
      <p role="status">{grade.isPending ? t.grading : failed ? t.failed(count) : t.waiting(count)}</p>
      <Button variant="outline" aria-disabled={grade.isPending} onClick={() => { if (!grade.isPending) grade.mutate(); }}>
        {failed ? t.retry : t.action}
      </Button>
    </div>
  );
}
