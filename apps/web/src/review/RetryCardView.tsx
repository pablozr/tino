import type { AnswerCardResponse, ReviewItem } from "@tino/core";
import { useEffect, useId, useRef, useState } from "react";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { CardAnswer } from "./CardAnswer.tsx";
import { reviewMessages } from "./messages.ts";
import styles from "./ReviewCardView.module.css";

/** Treino do cartão errado: a pessoa tenta lembrar, revela e segue. Nada é enviado. */
export function RetryCardView({
  card,
  optionOrder,
  rubric,
  from,
  isLast,
  onNext,
}: {
  card: ReviewItem["cards"][number];
  optionOrder: number[] | undefined;
  rubric: AnswerCardResponse["rubric"];
  from: string | undefined;
  isLast: boolean;
  onNext: () => void;
}) {
  const t = useMessages(reviewMessages);
  const [revealed, setRevealed] = useState(false);
  const answerId = useId();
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
        <CodeText>{card.prompt}</CodeText>
      </h2>
      {card.options ? (
        <ul className={styles.options}>
          {(optionOrder ?? card.options.map((_, index) => index + 1)).map((number) => {
            const right = revealed && rubric.expectedOption === number;
            return (
              <li key={number} className={`${styles.option} ${styles.static} ${right ? styles.right : ""}`}>
                <Icon name={right ? "ok" : "circle"} />
                <span className={styles.optionLabel}><CodeText>{card.options?.[number - 1] ?? ""}</CodeText></span>
                {right ? <span className={styles.tag} style={{ color: "var(--ok)" }}>{t.card.correct}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {revealed ? <CardAnswer rubric={rubric} id={answerId} /> : null}
      {revealed && from !== undefined ? (
        <p className={styles.hint}>
          {t.card.from} <span lang={contentLang(from)}>{from}</span>
        </p>
      ) : null}
      <div className={styles.row}>
        {revealed ? (
          <Button ref={nextRef} variant="primary" aria-keyshortcuts="Enter" aria-describedby={answerId} onClick={onNext}>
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
