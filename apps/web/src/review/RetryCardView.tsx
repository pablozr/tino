import type { AnswerCardResponse, ReviewItem } from "@tino/core";
import { useEffect, useRef, useState } from "react";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { reviewMessages } from "./messages.ts";
import styles from "./ReviewCardView.module.css";

/** Treino do cartão errado: a pessoa tenta lembrar, revela e segue. Nada é enviado. */
export function RetryCardView({
  card,
  rubric,
  from,
  isLast,
  onNext,
}: {
  card: ReviewItem["cards"][number];
  rubric: AnswerCardResponse["rubric"];
  from: string | undefined;
  isLast: boolean;
  onNext: () => void;
}) {
  const t = useMessages(reviewMessages);
  const [revealed, setRevealed] = useState(false);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    (revealed ? nextRef : promptRef).current?.focus();
  }, [revealed]);
  useHotkey(["Enter"], (event) => {
    event.preventDefault();
    if (revealed) onNext();
    else setRevealed(true);
  });

  return (
    <div className={styles.card}>
      <span className={styles.chip}>
        <Icon name="recall" />
        {t.card.retryChip}
      </span>
      <h2 ref={promptRef} tabIndex={-1} className={styles.prompt}>
        {card.prompt}
      </h2>
      {card.options ? (
        <ul className={styles.options}>
          {card.options.map((label, index) => {
            const right = revealed && rubric.expectedOption === index + 1;
            return (
              <li key={label} className={`${styles.option} ${styles.static} ${right ? styles.right : ""}`}>
                <Icon name={right ? "ok" : "circle"} />
                <span className={styles.optionLabel}>{label}</span>
                {right ? <span className={styles.tag} style={{ color: "var(--ok)" }}>{t.card.correct}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {revealed && !card.options ? (
        <div className={styles.explain}>
          <b>{t.card.expected}</b>
          <ul>
            {rubric.criteria.map((criterion) => (
              <li key={criterion}>{criterion}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {revealed && rubric.explanation ? (
        <div className={styles.explain}>
          <b>{t.card.why}</b> <Markdown>{rubric.explanation}</Markdown>
        </div>
      ) : null}
      {revealed && from !== undefined ? (
        <p className={styles.hint}>
          {t.card.from} <span lang={contentLang(from)}>{from}</span>
        </p>
      ) : null}
      <div className={styles.row}>
        {revealed ? (
          <Button ref={nextRef} variant="primary" aria-keyshortcuts="Enter" onClick={onNext}>
            {isLast ? t.card.seeSummary : t.card.nextCard} <Kbd hidden>Enter</Kbd>
          </Button>
        ) : (
          <Button variant="primary" aria-keyshortcuts="Enter" onClick={() => setRevealed(true)}>
            {t.card.reveal} <Kbd hidden>Enter</Kbd>
          </Button>
        )}
      </div>
    </div>
  );
}
