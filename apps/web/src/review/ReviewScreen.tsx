import type { AnswerCardResponse, ReviewItem } from "@tino/core";
import { useState } from "react";
import { routeHref } from "../app/routes.ts";
import { useToday } from "../today/useToday.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { ReviewCardView } from "./ReviewCardView.tsx";
import styles from "./ReviewScreen.module.css";
import { ReviewSummary } from "./ReviewSummary.tsx";
import { cardTone } from "./tone.ts";
import { useReviewAssessments } from "./useReviewAssessments.ts";

function goToToday() {
  location.hash = routeHref({ screen: "today" });
}

export function ReviewScreen({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { today } = useToday();
  if (today.data === undefined) return null;
  const item = today.data.session?.items.find(
    (i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === courseId && i.lessonRef.lessonId === lessonId,
  );
  if (item === undefined) {
    return (
      <p className={styles.missing}>
        Esta revisão não está na sessão de hoje. <a href={routeHref({ screen: "today" })}>Voltar ao Hoje</a>
      </p>
    );
  }
  return <ReviewSession key={item.id} item={item} />;
}

function ReviewSession({ item }: { item: ReviewItem }) {
  const [queue] = useState(() => item.cards.filter((card) => card.status === "pending").map((card) => card.id));
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, AnswerCardResponse>>({});
  const remote = useReviewAssessments(item.lessonRef);
  useHotkey(["Escape"], goToToday, true);

  function assessmentOf(cardId: string) {
    const fromServer = remote.data?.assessments.find((a) => a.item.target === "card" && a.item.cardId === cardId);
    return fromServer?.status === "corrigida" ? fromServer : (results[cardId]?.assessment ?? fromServer);
  }

  const assessments = item.cards.map((card) => assessmentOf(card.id));
  const done = index >= queue.length;
  const currentId = done ? undefined : queue[index];
  const current = item.cards.find((card) => card.id === currentId);

  return (
    <>
      <header className={styles.header}>
        <div className={styles.crumb}>
          <a href={routeHref({ screen: "today" })}>Hoje</a>
          <Icon name="forward" />
          <span className={styles.title}>{item.title}</span>
        </div>
        <div className={styles.right}>
          {current ? <span className={styles.count}>{`Cartão ${item.cards.indexOf(current) + 1} de ${item.cards.length}`}</span> : null}
          <div className={styles.segs} role="progressbar" aria-valuemin={0} aria-valuemax={item.cards.length} aria-valuenow={assessments.filter((a) => a !== undefined).length}>
            {item.cards.map((card, i) => (
              <span key={card.id} className={styles[card.id === currentId ? "now" : cardTone(assessments[i])]} />
            ))}
          </div>
          {done ? null : (
            <Button onClick={goToToday}>
              Sair <Kbd>Esc</Kbd>
            </Button>
          )}
        </div>
      </header>
      <div className={styles.body}>
        <div className={styles.col}>
          {current ? (
            <ReviewCardView
              key={current.id}
              card={current}
              item={item}
              result={results[current.id]}
              isLast={index === queue.length - 1}
              onAnswered={(result) => setResults((all) => ({ ...all, [current.id]: result }))}
              onNext={() => setIndex((i) => i + 1)}
            />
          ) : (
            <ReviewSummary cards={item.cards} assessments={assessments} />
          )}
        </div>
      </div>
    </>
  );
}
