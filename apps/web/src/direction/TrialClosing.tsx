import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CloseTrialRequest, TrialClosing as Closing, TrialOutcome } from "@tino/core";
import { type RefObject, useId } from "react";
import { ApiError, postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import styles from "../today/TodayScreen.module.css";
import { Button } from "../ui/Button.tsx";
import { getDirectionRun, openForm } from "./direction-run.ts";
import { fullDate } from "./format.ts";
import { directionMessages } from "./messages.ts";
import { useDirections } from "./useDirections.ts";

/** Grava a decisão. Ajustar e trocar seguem em Rumo, onde já estão as perguntas e as outras direções. */
export function useCloseTrial({ name, revision }: { name: string; revision: string }) {
  const text = directionMessages[useLanguage()].closing;
  const queryClient = useQueryClient();
  const brief = useDirections().data?.current?.brief;
  const reload = () => Promise.all([queryKeys.today, queryKeys.directions].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const close = useMutation({
    mutationFn: (outcome: TrialOutcome) => {
      const body: CloseTrialRequest = { revision, outcome };
      return postJson(`/api/directions/${name}/close-trial`, body);
    },
    onSuccess: (_, outcome) => {
      // Uma pesquisa em andamento, ou que falhou, já tem as respostas dela na tela.
      if (outcome === "adjust" && brief && !getDirectionRun().run) openForm(0, true, brief, null);
      if (outcome !== "continue") location.hash = routeHref({ screen: "direction" });
      return reload();
    },
    // Na recusa, o motivo aparece já, e a releitura traz o rumo que está no arquivo.
    onError: () => void reload(),
  });
  return {
    pending: close.isPending,
    error: close.isError ? (close.error instanceof ApiError && close.error.code ? close.error.message : text.error) : null,
    answer: (outcome: TrialOutcome) => {
      if (!close.isPending) close.mutate(outcome);
    },
  };
}

/** O fim do teste da direção: o que aconteceu, a pergunta que ele tinha e três saídas. */
export function TrialClosing({ closing, headingRef }: {
  closing: Closing;
  /** Só em Agora, onde fechar o teste é o passo do dia; em Rumo é um bloco dentro da direção. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
}) {
  const language = useLanguage();
  const text = directionMessages[language].closing;
  const { pending, error, answer } = useCloseTrial(closing);
  const titleId = useId();
  const disabled = pending || undefined;
  const title = <>{text.title} <span lang={contentLang(closing.title)}>{closing.title}</span></>;
  return (
    <section aria-labelledby={titleId} className={headingRef ? styles.now : styles.week}>
      {headingRef ? <h2 id={titleId} ref={headingRef} tabIndex={-1} className={styles.title}>{title}</h2> : <h3 id={titleId}>{title}</h3>}
      <div className={styles.reason}>
        <p>{text.summary(closing, fullDate(closing.endedOn, language))}</p>
        <p>{text.question} <span lang={contentLang(closing.question)}>{closing.question}</span></p>
        <p>{directionMessages[language].option.goodSign} <span lang={contentLang(closing.goodSign)}>{closing.goodSign}</span></p>
        <p>{text.ask}</p>
      </div>
      <div className={styles.actions}>
        <Button variant="outline" aria-disabled={disabled} onClick={() => answer("continue")}>{text.continue}</Button>
        <Button variant="outline" aria-disabled={disabled} onClick={() => answer("adjust")}>{text.adjust}</Button>
        <Button variant="outline" aria-disabled={disabled} onClick={() => answer("switch")}>{text.switch}</Button>
      </div>
      <p className={styles.hint}>{text.hint}</p>
      {error ? <p role="alert" className={styles.failure}>{error}</p> : null}
    </section>
  );
}
