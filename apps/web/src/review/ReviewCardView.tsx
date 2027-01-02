import type { AnswerCardResponse, Confidence, ReviewItem } from "@tino/core";
import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "../api/client.ts";
import { ConfidenceButtons } from "../assessment/ConfidenceButtons.tsx";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { cardDraftKey, keepDraft, readDraft } from "../tutor/draftStore.ts";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { focusRadio, onRadioKeyDown, radioTabIndex } from "../ui/radioGroup.ts";
import { useHotkey } from "../ui/useHotkey.ts";
import { CardAnswer } from "./CardAnswer.tsx";
import { reviewMessages } from "./messages.ts";
import styles from "./ReviewCardView.module.css";
import { useAnswerCard } from "./useAnswerCard.ts";

export function ReviewCardView({
  card,
  item,
  optionOrder,
  result,
  isLast,
  focusPrompt = false,
  from,
  onSent,
  onAnswered,
  onNext,
}: {
  card: ReviewItem["cards"][number];
  item: ReviewItem;
  /** Números originais das opções na ordem em que aparecem. Só a tela usa a posição; enviar e corrigir usam o original. */
  optionOrder?: number[] | undefined;
  result: AnswerCardResponse | undefined;
  isLast: boolean;
  /** Chegou depois de outro cartão: o foco vai para a pergunta, e não fica perdido no corpo da página. */
  focusPrompt?: boolean;
  /** Revisão misturada: o nome da aula, que só aparece depois da resposta. */
  from?: string | undefined;
  onSent?: (result: AnswerCardResponse) => void;
  onAnswered: (result: AnswerCardResponse) => void;
  onNext: () => void;
}) {
  const t = useMessages(reviewMessages);
  // O que foi escrito volta depois de sair ou recarregar; some quando a resposta é aceita.
  const draftKey = cardDraftKey(item.lessonRef, card.id);
  const [text, setTextState] = useState(() => readDraft(draftKey));
  const setText = (value: string) => {
    setTextState(value);
    keepDraft(draftKey, value);
  };
  const [option, setOption] = useState<number>();
  const startedAt = useRef(Date.now());
  const optionsRef = useRef<HTMLDivElement>(null);
  const answerCard = useAnswerCard(onSent);
  const options = card.options ?? [];
  // Fixada ao montar: reconsultar as avaliações não troca as opções de quem está respondendo.
  const [order] = useState(() => optionOrder ?? options.map((_, index) => index + 1));
  const position = order.indexOf(option ?? 0) + 1 || undefined;
  const answerId = useId();
  const promptRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const answeredHere = useRef(false);

  useEffect(() => {
    if (focusPrompt && card.kind === "selecao") promptRef.current?.focus();
    // Só ao montar: o cartão novo recebe o foco uma vez.
  }, []);

  // Respondeu aqui: o foco vai para o botão de seguir, que o Enter aciona.
  useEffect(() => {
    if (result && answeredHere.current) nextRef.current?.focus();
  }, [result]);

  function answer(body: { option: number } | { text: string }, confidence: Confidence) {
    if (answerCard.isPending || result) return;
    answerCard.mutate(
      { ...item.lessonRef, cardId: card.id, question: { prompt: card.prompt, options: card.options }, ...("option" in body ? { option: body.option, text: "" } : body), elapsedMs: Date.now() - startedAt.current, confidence },
      {
        onSuccess: (data) => {
          answeredHere.current = true;
          onAnswered(data);
        },
      },
    );
  }

  useHotkey(
    card.kind === "selecao" ? order.map((_, index) => String(index + 1)) : [],
    (event) => {
      if (result || answerCard.isPending) return;
      setOption(order[Number(event.key) - 1]!);
      focusRadio(optionsRef.current, Number(event.key));
    },
  );

  useHotkey(["Enter"], (event) => {
    if (result) {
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
      <h2 ref={promptRef} tabIndex={card.kind === "selecao" ? -1 : undefined} className={styles.prompt}>
        <CodeText>{card.prompt}</CodeText>
      </h2>
      {card.kind === "selecao" ? (
        <div
          ref={optionsRef}
          role="radiogroup"
          aria-label={t.card.options}
          className={styles.options}
          onKeyDown={(event) => {
            if (!result && !answerCard.isPending) onRadioKeyDown(event, position, order.length, (next) => setOption(order[next - 1]!));
          }}
        >
          {order.map((number, index) => {
            const isExpected = expectedOption === number;
            const isChosen = check?.chosen === number;
            const mark = isChosen && !isExpected ? "miss" : isExpected ? "ok" : null;
            const tag = isChosen ? (isExpected ? t.card.yourChoiceCorrect : t.card.yourChoice) : isExpected ? t.card.correct : null;
            return (
              <button
                key={number}
                type="button"
                role="radio"
                aria-checked={result ? isChosen : option === number}
                aria-keyshortcuts={result ? undefined : String(index + 1)}
                tabIndex={radioTabIndex(index + 1, position)}
                disabled={result !== undefined}
                aria-disabled={answerCard.isPending}
                className={`${styles.option} ${mark === "miss" ? styles.wrong : ""} ${mark === "ok" ? styles.right : ""}`}
                onClick={() => {
                  if (!result && !answerCard.isPending) setOption(number);
                }}
              >
                <Icon name={mark ?? (option === number ? "circleDot" : "circle")} />
                <span className={styles.optionLabel}><CodeText>{options[number - 1] ?? ""}</CodeText></span>
                {tag ? <span className={styles.tag} style={{ color: `var(--${mark})` }}>{tag}</span> : null}
                {result ? null : <Kbd hidden>{index + 1}</Kbd>}
              </button>
            );
          })}
        </div>
      ) : result && text.trim() === "" ? null : (
        <textarea
          autoFocus
          className={styles.textarea}
          placeholder={t.card.placeholder}
          value={text}
          readOnly={result !== undefined}
          onChange={(event) => setText(event.target.value)}
        />
      )}
      {result ? <CardAnswer rubric={result.rubric} id={answerId} /> : null}
      {card.kind === "selecao" && !result ? (
        <div className={styles.row}>
          <ConfidenceButtons disabled={option === undefined} pending={answerCard.isPending} onPick={(confidence) => option !== undefined && answer({ option }, confidence)} />
        </div>
      ) : null}
      {result && from !== undefined ? (
        <p className={styles.hint}>
          {t.card.from} <span lang={contentLang(from)}>{from}</span>
        </p>
      ) : null}
      {result ? (
        <div className={styles.row}>
          <Button ref={nextRef} variant="primary" aria-keyshortcuts="Enter" aria-describedby={answerId} onClick={onNext}>
            {isLast ? t.card.seeSummary : t.card.nextCard} <Kbd hidden>Enter</Kbd>
          </Button>
          {card.kind === "texto" || check?.correct ? null : <span className={styles.hint}>{t.card.spacingHint}</span>}
        </div>
      ) : null}
      {card.kind === "texto" && !result ? (
        <div className={styles.row}>
          <ConfidenceButtons pending={answerCard.isPending} onPick={(confidence) => answer({ text: text.trim() }, confidence)} />
          <Button aria-keyshortcuts="Control+." onClick={() => answer({ text: "" }, "chute")} aria-disabled={answerCard.isPending}>
            {t.card.dontKnow} <Kbd hidden>Ctrl .</Kbd>
          </Button>
        </div>
      ) : null}
      {answerCard.isError ? <p role="alert" className={styles.hint}>{answerCard.error instanceof ApiError && answerCard.error.status === 409 ? answerCard.error.message : t.card.sendError}</p> : null}
    </div>
  );
}
