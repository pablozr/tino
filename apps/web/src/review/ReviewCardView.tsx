import type { AnswerCardResponse, ReviewItem } from "@tino/core";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./ReviewCardView.module.css";
import { useAnswerCard } from "./useAnswerCard.ts";

export function ReviewCardView({
  card,
  item,
  result,
  isLast,
  onAnswered,
  onNext,
}: {
  card: ReviewItem["cards"][number];
  item: ReviewItem;
  result: AnswerCardResponse | undefined;
  isLast: boolean;
  onAnswered: (result: AnswerCardResponse) => void;
  onNext: () => void;
}) {
  const [text, setText] = useState("");
  const startedAt = useRef(Date.now());
  const answerCard = useAnswerCard();
  const options = card.options ?? [];

  function answer(body: { option: number } | { text: string }) {
    if (answerCard.isPending || result) return;
    answerCard.mutate(
      { ...item.lessonRef, cardId: card.id, ...("option" in body ? { option: body.option, text: "" } : body), elapsedMs: Date.now() - startedAt.current },
      {
        onSuccess: (data) => {
          onAnswered(data);
          if (card.kind === "texto") onNext();
        },
      },
    );
  }

  useHotkey(
    card.kind === "selecao" ? options.map((_, index) => String(index + 1)) : [],
    (event) => answer({ option: Number(event.key) }),
  );

  useHotkey(["Enter"], (event) => {
    if (card.kind === "selecao" && result) {
      event.preventDefault();
      onNext();
    }
  });

  useEffect(() => {
    if (card.kind !== "texto") return;
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === "Enter") {
        event.preventDefault();
        answer({ text: text.trim() });
      } else if (event.key === ".") {
        event.preventDefault();
        answer({ text: "" });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const check = result?.assessment.option;
  const expectedOption = result?.rubric.expectedOption;

  return (
    <div className={styles.card}>
      <span className={styles.chip}>
        <Icon name={card.kind === "selecao" ? "circleDot" : "lesson"} />
        {card.kind === "selecao" ? "Seleção · conferida na hora" : "Texto · corrigido no fim"}
      </span>
      <h2 className={styles.prompt}>{card.prompt}</h2>
      {card.kind === "selecao" ? (
        <div role="radiogroup" aria-label="Opções" className={styles.options}>
          {options.map((label, index) => {
            const number = index + 1;
            const isExpected = expectedOption === number;
            const isChosen = check?.chosen === number;
            const mark = isChosen && !isExpected ? "miss" : isExpected ? "ok" : null;
            const tag = isChosen ? (isExpected ? "Sua escolha · certa" : "Sua escolha") : isExpected ? "Certa" : null;
            return (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={isChosen}
                disabled={result !== undefined || answerCard.isPending}
                className={`${styles.option} ${result && isChosen && !isExpected ? styles.wrong : ""} ${result && isExpected ? styles.right : ""}`}
                onClick={() => answer({ option: number })}
              >
                <Icon name={mark ?? "circle"} />
                <span className={styles.optionLabel}>{label}</span>
                {tag ? <span className={styles.tag} style={{ color: `var(--${mark})` }}>{tag}</span> : null}
                {result ? null : <Kbd>{number}</Kbd>}
              </button>
            );
          })}
        </div>
      ) : (
        <textarea
          autoFocus
          className={styles.textarea}
          placeholder="Escreva com as suas palavras"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      )}
      {result?.rubric.explanation ? (
        <div className={styles.explain}>
          <b>Por quê.</b> <Markdown>{result.rubric.explanation}</Markdown>
        </div>
      ) : null}
      {card.kind === "selecao" && result ? (
        <div className={styles.row}>
          <Button variant="primary" onClick={onNext}>
            {isLast ? "Ver resumo" : "Próximo cartão"} <Kbd>Enter</Kbd>
          </Button>
          {check?.correct ? null : <span className={styles.hint}>Este cartão volta antes; os certos se espaçam mais.</span>}
        </div>
      ) : null}
      {card.kind === "texto" ? (
        <div className={styles.row}>
          <Button variant="primary" onClick={() => answer({ text: text.trim() })} disabled={answerCard.isPending}>
            Responder <Kbd>Ctrl Enter</Kbd>
          </Button>
          <Button onClick={() => answer({ text: "" })} disabled={answerCard.isPending}>
            Não sei <Kbd>Ctrl .</Kbd>
          </Button>
        </div>
      ) : null}
      {answerCard.isError ? <p className={styles.hint}>Não foi possível enviar a resposta. Tente de novo.</p> : null}
    </div>
  );
}
