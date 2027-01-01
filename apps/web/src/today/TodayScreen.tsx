import type { SessionItem } from "@tino/core";
import { useState } from "react";
import { routeHref } from "../app/routes.ts";
import { Cover } from "../covers/Cover.tsx";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { formatLongDate, nextReviewText, reviewOnlySummary, sessionTitle } from "./format.ts";
import { todayMessages } from "./messages.ts";
import { ProgressAside } from "./ProgressAside.tsx";
import { RecallPanel } from "./RecallPanel.tsx";
import { SessionList, sessionRowSelector } from "./SessionList.tsx";
import { TodayEmpty } from "./TodayEmpty.tsx";
import styles from "./TodayScreen.module.css";
import { useToday } from "./useToday.ts";

function goToTutor() {
  location.hash = routeHref({ screen: "tutor" });
}

function focusRow(item: SessionItem) {
  document.querySelector<HTMLElement>(sessionRowSelector(item.id))?.focus();
}

export function TodayScreen() {
  const language = useLanguage();
  const text = todayMessages[language];
  const { today, setStatus } = useToday();
  const [selectedId, setSelectedId] = useState<string>();
  const [recallId, setRecallId] = useState<string>();

  const data = today.data;
  const session = data?.session ?? null;
  const items = session?.items ?? [];
  const current = items.find((item) => item.status === "pending");
  const selected = items.find((item) => item.id === (selectedId ?? current?.id));
  const recall = items.find((item) => item.id === recallId);
  const minutes = items.reduce((sum, item) => sum + item.minutes, 0);
  // Dia só de revisão: há revisão e nenhuma aula, então a tela diz isso e o botão leva direto à revisão.
  const reviewOnly = items.some((item) => item.kind === "review") && !items.some((item) => item.kind === "lesson");
  // O resumo conta só o que falta: itens e cartões já feitos saem da conta.
  const pending = items.filter((item) => item.status === "pending");
  const pendingMinutes = pending.reduce((sum, item) => sum + item.minutes, 0);
  const started = current !== undefined && pending.length < items.length;
  const reviewCards = pending.reduce((sum, item) => sum + (item.kind === "review" ? item.cards.filter((card) => card.status === "pending").length : 0), 0);
  // Com cartões de duas ou mais aulas, o botão principal mistura os assuntos; cada linha segue abrindo a própria aula.
  const mixed = items.filter((item) => item.kind === "review" && item.cards.some((card) => card.status === "pending")).length >= 2;
  // Sem nada pendente hoje, a tela diz quando os cartões voltam.
  const nextReview = !current && data?.nextReview ? nextReviewText(data.nextReview, new Date(), language) : undefined;

  function open(item: SessionItem) {
    if (item.kind === "lesson") {
      location.hash = routeHref({ screen: "lesson", ...item.lessonRef, from: "today" });
    } else if (item.kind === "recall") {
      setRecallId(item.id);
    } else if (item.kind === "review") {
      location.hash = routeHref({ screen: "review", ...item.lessonRef });
    }
  }

  function start() {
    if (current?.kind === "review" && mixed) location.hash = routeHref({ screen: "review" });
    else if (current) open(current);
  }

  function move(step: number) {
    const index = items.findIndex((item) => item.id === selected?.id);
    const next = items[Math.min(items.length - 1, Math.max(0, index + step))];
    if (!next) return;
    setSelectedId(next.id);
    // O foco acompanha a linha escolhida, para o Tab e o leitor de tela continuarem dali.
    focusRow(next);
  }

  useHotkey(["ArrowDown", "j"], (event) => {
    event.preventDefault();
    move(1);
  });
  useHotkey(["ArrowUp", "k"], (event) => {
    event.preventDefault();
    move(-1);
  });
  useHotkey(["Enter"], () => {
    if (selected === current) start();
    else if (selected) open(selected);
  });

  return (
    <>
      <div className={styles.frame}>
        <div className={styles.body}>
          <div className={styles.main}>
            <div>
              <div className={styles.day}>
                <TopBar title={text.title}>{formatLongDate(new Date(), language)}</TopBar>
              </div>
              {today.isPending ? <p role="status" className={styles.secondary}>{text.loading}</p> : null}
              {today.isError ? <ErrorState message={text.loadError} onRetry={() => void today.refetch()} /> : null}
              {data && (data.needsInterview || items.length === 0) ? (
                <TodayEmpty needsInterview={data.needsInterview} hasCourse={data.andamento.course !== null} nextReview={nextReview} onStart={goToTutor} />
              ) : null}
              {session && !data?.needsInterview && items.length > 0 ? (
                <section aria-label={text.sessionLabel} className={styles.session}>
                  <div className={styles.heading}>
                    <h2 className={styles.title}>{reviewOnly ? text.reviewDayTitle : started ? text.remainingTitle(pendingMinutes) : sessionTitle(minutes, language)}</h2>
                    {reviewOnly && reviewCards > 0 ? <p className={styles.lead}>{reviewOnlySummary(reviewCards, pendingMinutes, language)}</p> : null}
                    <p className={styles.rationale} lang={contentLang(session.rationale)}>{session.rationale}</p>
                    {session.notice ? <p className={styles.notice}>{session.notice}</p> : null}
                    {session.generation.state === "running" ? (
                      <p className={styles.notice}>{text.adjusting}</p>
                    ) : null}
                  </div>
                  <div className={styles.strip} aria-hidden="true">
                    {items.map((item) => (
                      <span
                        key={item.id}
                        className={styles.part}
                        data-state={item.id === current?.id ? "current" : item.status}
                        style={{ flexGrow: item.minutes }}
                      />
                    ))}
                  </div>
                  <div className={styles.actions}>
                    {current ? (
                      <Button variant="primary" aria-keyshortcuts="Enter" onClick={start}>
                        {started ? text.continueSession : reviewOnly && current.kind === "review" ? text.startReview : text.start} <Kbd hidden>Enter</Kbd>
                      </Button>
                    ) : null}
                    <a href={routeHref({ screen: "tutor", ask: "ordem" })} className={styles.whyLink}>
                      {text.whyOrder}
                    </a>
                  </div>
                  <SessionList
                    items={items}
                    selectedId={selected?.id}
                    currentId={current?.id}
                    onSelect={setSelectedId}
                    onOpen={open}
                  />
                  {nextReview ? <p className={styles.nextReview}>{nextReview}</p> : null}
                  {recall?.kind === "recall" ? (
                    <RecallPanel
                      key={recall.id}
                      question={recall.question}
                      answer={recall.answer}
                      onNext={() => {
                        setStatus.mutate({ id: recall.id, status: "done" });
                        setRecallId(undefined);
                        setSelectedId(undefined);
                        // O painel some: o foco vai para o próximo item a fazer ou, se este era o último, para a linha dele.
                        focusRow(pending.find((item) => item.id !== recall.id) ?? recall);
                      }}
                    />
                  ) : null}
                </section>
              ) : null}
            </div>
            {data?.andamento.course ? <Cover id={data.andamento.course.id} title={data.andamento.course.title} ribbon className={styles.cover} /> : null}
          </div>
          {today.isPending || data ? <ProgressAside andamento={data?.andamento} /> : null}
        </div>
      </div>
    </>
  );
}
