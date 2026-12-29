import type { AnswerCardResponse, Confidence, ReviewItem } from "@tino/core";
import { useEffect, useId, useRef, useState } from "react";
import { ConfidenceButtons } from "../assessment/ConfidenceButtons.tsx";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { focusRadio, onRadioKeyDown, radioTabIndex } from "../ui/radioGroup.ts";
import { useHotkey } from "../ui/useHotkey.ts";
import { reviewMessages } from "./messages.ts";
import styles from "./ReviewCardView.module.css";
import { useAnswerCard } from "./useAnswerCard.ts";

export function ReviewCardView({
  card,
  item,
  result,
  isLast,
  focusPrompt = false,
  onAnswered,
  onNext,
}: {
  card: ReviewItem["cards"][number];
  item: ReviewItem;
  result: AnswerCardResponse | undefined;
  isLast: boolean;
  /** Chegou depois de outro cartão: o foco vai para a pergunta, e não fica perdido no corpo da página. */
  focusPrompt?: boolean;
  onAnswered: (result: AnswerCardResponse) => void;
  onNext: () => void;
}) {
  const t = useMessages(reviewMessages);
  const { language, lang } = useContentTags();
  const promptId = useId();
  const [text, setText] = useState("");
  const [option, setOption] = useState<number>();
  const startedAt = useRef(Date.now());
  const optionsRef = useRef<HTMLDivElement>(null);
  const answerCard = useAnswerCard();
  const options = card.options ?? [];
  const promptRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const answeredHere = useRef(false);

  useEffect(() => {
    if (focusPrompt && card.kind === "selecao") promptRef.current?.focus();
    // Só ao montar: o cartão novo recebe o foco uma vez.
  }, []);

  // Respondeu a seleção aqui: o foco vai para o botão de seguir, que o Enter aciona.
  useEffect(() => {
    if (result && answeredHere.current) nextRef.current?.focus();
  }, [result]);

  function answer(body: { option: number } | { text: string }, confidence: Confidence) {
    if (answerCard.isPending || result) return;
    answerCard.mutate(
      { ...item.lessonRef, cardId: card.id, ...("option" in body ? { option: body.option, text: "" } : body), elapsedMs: Date.now() - startedAt.current, confidence },
      {
        onSuccess: (data) => {
          answeredHere.current = true;
          onAnswered(data);
          if (card.kind === "texto") onNext();
        },
      },
    );
  }

  useHotkey(
    card.kind === "selecao" ? options.map((_, index) => String(index + 1)) : [],
    (event) => {
      if (result || answerCard.isPending) return;
      setOption(Number(event.key));
      focusRadio(optionsRef.current, Number(event.key));
    },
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
      if ((event.ctrlKey || event.metaKey) && event.key === ".") {
        event.preventDefault();
        answer({ text: "" }, "chute");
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
        {card.kind === "selecao" ? t.card.choiceChip : t.card.textChip}
      </span>
      <h2 ref={promptRef} id={promptId} lang={lang(card.prompt)} tabIndex={card.kind === "selecao" ? -1 : undefined} className={styles.prompt}>
        {card.prompt}
      </h2>
      {card.kind === "selecao" ? (
        <div
          ref={optionsRef}
          role="radiogroup"
          aria-label={t.card.options}
          className={styles.options}
          onKeyDown={(event) => {
            if (!result && !answerCard.isPending) onRadioKeyDown(event, option, options.length, setOption);
          }}
        >
          {options.map((label, index) => {
            const number = index + 1;
            const isExpected = expectedOption === number;
            const isChosen = check?.chosen === number;
            const mark = isChosen && !isExpected ? "miss" : isExpected ? "ok" : null;
            const tag = isChosen ? (isExpected ? t.card.yourChoiceCorrect : t.card.yourChoice) : isExpected ? t.card.correct : null;
            return (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={result ? isChosen : option === number}
                aria-keyshortcuts={result ? undefined : String(number)}
                tabIndex={radioTabIndex(number, option)}
                disabled={result !== undefined}
                aria-disabled={answerCard.isPending}
                className={`${styles.option} ${mark === "miss" ? styles.wrong : ""} ${mark === "ok" ? styles.right : ""}`}
                onClick={() => {
                  if (!result && !answerCard.isPending) setOption(number);
                }}
              >
                <Icon name={mark ?? (option === number ? "circleDot" : "circle")} />
                <span className={styles.optionLabel} lang={lang(label)}>{label}</span>
                {tag ? <span className={styles.tag} style={{ color: `var(--${mark})` }}>{tag}</span> : null}
                {result ? null : <Kbd hidden>{number}</Kbd>}
              </button>
            );
          })}
        </div>
      ) : (
        <textarea
          autoFocus
          aria-labelledby={promptId}
          className={styles.textarea}
          placeholder={t.card.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      )}
      {result?.rubric.explanation ? (
        <div className={styles.explain}>
          <b>{t.card.why}</b> <Markdown contentLanguage={language(result.rubric.explanation)}>{result.rubric.explanation}</Markdown>
        </div>
      ) : null}
      {card.kind === "selecao" && !result ? (
        <div className={styles.row}>
          <ConfidenceButtons disabled={option === undefined} pending={answerCard.isPending} onPick={(confidence) => option !== undefined && answer({ option }, confidence)} />
        </div>
      ) : null}
      {card.kind === "selecao" && result ? (
        <div className={styles.row}>
          <Button ref={nextRef} variant="primary" aria-keyshortcuts="Enter" onClick={onNext}>
            {isLast ? t.card.seeSummary : t.card.nextCard} <Kbd hidden>Enter</Kbd>
          </Button>
          {check?.correct ? null : <span className={styles.hint}>{t.card.spacingHint}</span>}
        </div>
      ) : null}
      {card.kind === "texto" ? (
        <div className={styles.row}>
          <ConfidenceButtons pending={answerCard.isPending} onPick={(confidence) => answer({ text: text.trim() }, confidence)} />
          <Button aria-keyshortcuts="Control+." onClick={() => answer({ text: "" }, "chute")} aria-disabled={answerCard.isPending}>
            {t.card.dontKnow} <Kbd hidden>Ctrl .</Kbd>
          </Button>
        </div>
      ) : null}
      {answerCard.isError ? <p className={styles.hint}>{t.card.sendError}</p> : null}
    </div>
  );
}
