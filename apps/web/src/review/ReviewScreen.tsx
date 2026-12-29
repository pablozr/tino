import type { AnswerCardResponse, ReviewItem } from "@tino/core";
import { useState } from "react";
import { EmptyState } from "../ui/EmptyState.tsx";
import { routeHref } from "../app/routes.ts";
import { detectContentLanguage } from "../language/content-language.ts";
import { contentTags, CourseLanguage } from "../language/ContentLanguage.tsx";
import { useLanguage, useMessages } from "../language/language.ts";
import { ScreenHeading } from "../layout/ScreenHeading.tsx";
import { titleParts } from "../today/SessionList.tsx";
import { useToday } from "../today/useToday.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { reviewMessages } from "./messages.ts";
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
  if (today.data === undefined) return <ReviewStatus state={today.isError ? "error" : "loading"} />;
  const item = today.data.session?.items.find(
    (i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === courseId && i.lessonRef.lessonId === lessonId,
  );
  if (item === undefined) return <ReviewStatus state="missing" />;
  return <ReviewSession key={item.id} item={item} />;
}

// Sem a sessão em mãos, a barra fica com o caminho de volta e o texto diz o que houve.
function ReviewStatus({ state }: { state: "loading" | "error" | "missing" }) {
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
      {state === "missing" ? (
        <div className={styles.message}>
          <EmptyState href={routeHref({ screen: "today" })} action={t.screen.backToToday}>
            {t.screen.missing} {t.screen.missingHint}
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

function ReviewSession({ item }: { item: ReviewItem }) {
  const t = useMessages(reviewMessages);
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
  const current = item.cards.find((card) => card.id === queue[index]);
  const title = titleParts(item, useLanguage());
  const courseLanguage = detectContentLanguage([title.text, ...item.cards.flatMap((card) => [card.prompt, ...(card.options ?? [])])].join("\n"));
  const { lang } = contentTags(courseLanguage);

  return (
    <CourseLanguage language={courseLanguage}>
      <header className={styles.header}>
        <div className={styles.crumb}>
          <a href={routeHref({ screen: "today" })}>{t.screen.today}</a>
          <Icon name="forward" />
          <ScreenHeading title={title.prefix ? `${title.prefix} ${title.text}` : title.text} className={styles.title}>
            {title.prefix ? `${title.prefix} ` : null}
            <span lang={lang(title.text)}>{title.text}</span>
          </ScreenHeading>
        </div>
        <div className={styles.right}>
          {current ? <span className={styles.count}>{t.screen.cardCount(item.cards.indexOf(current) + 1, item.cards.length)}</span> : null}
          <div className={styles.segs} role="progressbar" aria-label={t.screen.progress} aria-valuemin={0} aria-valuemax={item.cards.length} aria-valuenow={assessments.filter((a) => a !== undefined).length}>
            {item.cards.map((card, i) => (
              <span key={card.id} className={styles[card.id === current?.id ? "now" : cardTone(assessments[i])]} />
            ))}
          </div>
          {current ? (
            <Button aria-keyshortcuts="Escape" onClick={goToToday}>
              {t.screen.exit} <Kbd hidden>Esc</Kbd>
            </Button>
          ) : null}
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
              focusPrompt={index > 0}
              onAnswered={(result) => setResults((all) => ({ ...all, [current.id]: result }))}
              onNext={() => setIndex((i) => i + 1)}
            />
          ) : (
            <ReviewSummary cards={item.cards} assessments={assessments} takeFocus={queue.length > 0} />
          )}
        </div>
      </div>
    </CourseLanguage>
  );
}
