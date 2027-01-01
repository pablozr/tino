import type { AnswerCardResponse, LearningChanges, ReviewCardRef, ReviewItem } from "@tino/core";
import { useEffect, useState } from "react";
import { EmptyState } from "../ui/EmptyState.tsx";
import { routeHref } from "../app/routes.ts";
import { useLanguage, useMessages } from "../language/language.ts";
import { ScreenHeading } from "../layout/ScreenHeading.tsx";
import { todayMessages } from "../today/messages.ts";
import { useToday } from "../today/useToday.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { interleave } from "./interleave.ts";
import { reviewMessages } from "./messages.ts";
import { markRepeated, repeatedCards } from "./repeated.ts";
import { RetryCardView } from "./RetryCardView.tsx";
import { ReviewCardView } from "./ReviewCardView.tsx";
import styles from "./ReviewScreen.module.css";
import { ReviewSummary } from "./ReviewSummary.tsx";
import { cardTone } from "./tone.ts";
import { useGradeOnLeave } from "./useGradeOnLeave.ts";
import { useReviewAssessments } from "./useReviewAssessments.ts";

/** "Replicação com líder", de "Revisão: Replicação com líder": o prefixo é da interface, o resto é o título da aula. */
function lessonTitle({ title }: ReviewItem): string {
  // O título pode vir no idioma antigo por um instante depois da troca; os dois prefixos são reconhecidos.
  const prefix = [todayMessages.pt.reviewPrefix, todayMessages.en.reviewPrefix].find((item) => title.startsWith(`${item} `));
  return prefix === undefined ? title : title.slice(prefix.length + 1);
}

function goToToday() {
  location.hash = routeHref({ screen: "today" });
}

/** Sem `courseId` e `lessonId`, é a revisão misturada: os cartões pendentes de todas as aulas do dia ou, com `cards`, só esses. */
export function ReviewScreen({ courseId, lessonId, cards }: { courseId?: string | undefined; lessonId?: string | undefined; cards?: ReviewCardRef[] | undefined }) {
  const { today } = useToday();
  const [started, setStarted] = useState<{ items: ReviewItem[]; date: string }>();
  // Aberta, a revisão não depende mais do Hoje: se a aula some no meio, o texto ainda não enviado continua na tela.
  if (started) return <ReviewSession items={started.items} date={started.date} mixed={courseId === undefined} />;
  if (today.data === undefined) return <ReviewStatus state={today.isError ? "error" : "loading"} />;
  const mixed = courseId === undefined;
  const ofDay = (today.data.session?.items ?? []).filter(
    (i): i is ReviewItem => i.kind === "review" && (mixed || (i.lessonRef.courseId === courseId && i.lessonRef.lessonId === lessonId)),
  );
  const items = cards ? onlyCards(ofDay, cards) : ofDay;
  if (items.length === 0) return <ReviewStatus state={mixed ? "empty" : "missing"} />;
  setStarted({ items, date: today.data.session!.date });
  return null;
}

function onlyCards(items: ReviewItem[], cards: ReviewCardRef[]): ReviewItem[] {
  return items
    .map((item) => ({
      ...item,
      cards: item.cards.filter(({ id }) => cards.some(({ lessonRef, cardId }) => cardId === id && lessonRef.courseId === item.lessonRef.courseId && lessonRef.lessonId === item.lessonRef.lessonId)),
    }))
    .filter((item) => item.cards.length > 0);
}

// Sem a sessão em mãos, a barra fica com o caminho de volta e o texto diz o que houve.
function ReviewStatus({ state }: { state: "loading" | "error" | "missing" | "empty" }) {
  const t = useMessages(reviewMessages);
  return (
    <>
      <header className={styles.header}>
        <div className={styles.crumb}>
          <a href={routeHref({ screen: "today" })}>{t.screen.today}</a>
          <Icon name="forward" />
          <ScreenHeading title={t.screen.title} className={styles.title} />
        </div>
      </header>
      {state === "missing" || state === "empty" ? (
        <div className={styles.message}>
          <EmptyState href={routeHref({ screen: "today" })} action={t.screen.backToToday}>
            {state === "empty" ? t.screen.nothing : t.screen.missing} {t.screen.missingHint}
          </EmptyState>
        </div>
      ) : (
        <p className={styles.message}>
          {state === "error" ? t.screen.openError : t.screen.loading}
          {state === "error" ? <> <a href={routeHref({ screen: "today" })}>{t.screen.backToToday}</a></> : null}
        </p>
      )}
    </>
  );
}

// Os ids de cartão se repetem entre aulas: a chave leva o item junto.
function entriesOf(item: ReviewItem) {
  return item.cards.map((card) => ({ key: `${item.id}/${card.id}`, item, card }));
}

// Alterna os cursos na ordem das aulas e, depois, as aulas na ordem dos cartões.
function mixedQueue(items: ReviewItem[]) {
  const courses = [...new Set(items.map((item) => item.lessonRef.courseId))];
  const lessons = interleave(courses.map((courseId) => items.filter((item) => item.lessonRef.courseId === courseId)));
  return interleave(lessons.map((item) => entriesOf(item).filter((entry) => entry.card.status === "pending")));
}

function ReviewSession({ items, date, mixed }: { items: ReviewItem[]; date: string; mixed: boolean }) {
  const t = useMessages(reviewMessages);
  const language = useLanguage();
  // Fixados na entrada: o Hoje reconsultado não muda a ordem nem a contagem.
  const [{ lessons, queue, before }] = useState(() => {
    const queue = mixed ? mixedQueue(items) : entriesOf(items[0]!).filter((entry) => entry.card.status === "pending");
    // Respondidos antes de a tela abrir (um F5 no meio): os errados ainda devem a repetição.
    const repeated = repeatedCards(date);
    const before = items.flatMap(entriesOf).filter((entry) => entry.card.status === "answered" && !repeated.has(entry.key));
    return { lessons: items, queue, before };
  });
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, AnswerCardResponse>>({});
  const [retries, setRetries] = useState<typeof queue>();
  const remote = useReviewAssessments(lessons.map((item) => item.lessonRef));
  useHotkey(["Escape"], goToToday, true);
  const finished = index >= queue.length;
  const onSent = useGradeOnLeave(finished);
  // O que mudou depende das respostas desta sessão: ao acabar a fila, consulta de novo.
  useEffect(() => {
    if (finished) for (const query of remote) void query.refetch();
  }, [finished]);

  function assessmentOf({ key, item, card }: (typeof queue)[number]) {
    const fromServer = remote[lessons.indexOf(item)]?.data?.assessments.find((a) => a.item.target === "card" && a.item.cardId === card.id);
    return fromServer?.status === "corrigida" ? fromServer : (results[key]?.assessment ?? fromServer);
  }

  const remoteOf = (entry: (typeof queue)[number]) => remote[lessons.indexOf(entry.item)];
  const rubricOf = (entry: (typeof queue)[number]) => results[entry.key]?.rubric ?? remoteOf(entry)?.data?.rubrics?.[entry.card.id];
  const loadingBefore = before.some((entry) => remoteOf(entry)?.isPending);
  const carried = before.filter((entry) => rubricOf(entry) && cardTone(assessmentOf(entry)) === "miss");
  // Na misturada, o errado de antes continua fazendo parte desta revisão.
  const cards = mixed ? [...carried, ...queue] : entriesOf(lessons[0]!);
  // O que já se sabe errado quando a fila acaba volta uma vez; correção pendente não entra.
  const missed = [...carried, ...queue.filter((entry) => results[entry.key] && cardTone(assessmentOf(entry)) === "miss")];
  if (retries === undefined && index >= queue.length && !loadingBefore) setRetries(missed);

  if (loadingBefore) return <ReviewStatus state="loading" />;
  if (mixed && cards.length === 0) return <ReviewStatus state="empty" />;

  const assessments = cards.map(assessmentOf);
  // Calculado no servidor, aula por aula: na misturada vale o primeiro caso na ordem das aulas.
  const firmed = remote.find((query) => query.data?.changes?.firmed)?.data?.changes?.firmed;
  const failing = remote.find((query) => query.data?.changes?.failing)?.data?.changes?.failing;
  const changes: LearningChanges = { ...(firmed && { firmed }), ...(failing && { failing }) };
  const current = queue[index];
  const retry = retries?.[index - queue.length];
  const orderOf = (entry: (typeof queue)[number]) => remoteOf(entry)?.data?.optionOrders?.[entry.card.id];
  // A ordem das opções vem do servidor: o cartão espera por ela para não trocar de lugar na frente da pessoa. Se a consulta falhar, vale a original.
  const waitingOrder = current?.card.options !== undefined && remoteOf(current)?.isPending === true;
  const lessonName = (item: ReviewItem) => (mixed ? lessonTitle(item) : undefined);

  return (
    <>
      <header className={styles.header}>
        <div className={styles.crumb}>
          <a href={routeHref({ screen: "today" })}>{t.screen.today}</a>
          <Icon name="forward" />
          <ScreenHeading title={mixed ? t.screen.title : lessons[0]!.title} className={styles.title} />
        </div>
        <div className={styles.right}>
          {current ? <span className={styles.count}>{t.screen.cardCount(cards.findIndex((entry) => entry.key === current.key) + 1, cards.length)}</span> : null}
          {retry ? <span className={styles.count}>{t.screen.retryCount(index - queue.length + 1, retries!.length)}</span> : null}
          <div className={styles.segs} role="progressbar" aria-label={t.screen.progress} aria-valuemin={0} aria-valuemax={cards.length} aria-valuenow={assessments.filter((a) => a !== undefined).length}>
            {cards.map((entry, i) => (
              <span key={entry.key} className={styles[entry.key === current?.key ? "now" : cardTone(assessments[i])]} />
            ))}
          </div>
          {current || retry ? (
            <Button aria-keyshortcuts="Escape" onClick={goToToday}>
              {t.screen.exit} <Kbd hidden>Esc</Kbd>
            </Button>
          ) : null}
        </div>
      </header>
      <div className={styles.body}>
        <div className={styles.col}>
          {current && waitingOrder ? (
            <p>{t.screen.loading}</p>
          ) : current ? (
            <ReviewCardView
              key={current.key}
              card={current.card}
              item={current.item}
              optionOrder={orderOf(current)}
              from={lessonName(current.item)}
              result={results[current.key]}
              isLast={index === queue.length - 1 && missed.length === 0}
              focusPrompt={index > 0}
              onSent={onSent}
              onAnswered={(result) => setResults((all) => ({ ...all, [current.key]: result }))}
              onNext={() => setIndex((i) => i + 1)}
            />
          ) : retry ? (
            <RetryCardView
              key={retry.key}
              card={retry.card}
              optionOrder={orderOf(retry)}
              rubric={rubricOf(retry)!}
              from={lessonName(retry.item)}
              isLast={index - queue.length === retries!.length - 1}
              onNext={() => {
                markRepeated(date, retry.key);
                setIndex((i) => i + 1);
              }}
            />
          ) : (
            <ReviewSummary cards={cards.map((entry) => entry.card)} assessments={assessments} changes={changes} takeFocus={queue.length > 0} />
          )}
        </div>
      </div>
    </>
  );
}
