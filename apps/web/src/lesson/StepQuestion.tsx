import type { LessonStep } from "@tino/core";
import { useState } from "react";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { onRadioKeyDown, radioTabIndex } from "../ui/radioGroup.ts";
import exerciseStyles from "./Exercise.module.css";
import styles from "./LessonSteps.module.css";
import { lessonMessages } from "./messages.ts";

/** Ordem de quem não recebeu uma do servidor: a da aula. */
export const naturalOrder = [1, 2, 3];

/** Checagem ou segundo caso de um passo: escolher, conferir e ler o porquê ou o conserto da opção marcada. */
export function StepQuestion({
  label,
  question,
  order = naturalOrder,
  picked,
  resultId,
  showCorrect,
  showWhy = false,
  onAnswer,
}: {
  label: string;
  question: LessonStep["check"];
  /** Ordem na tela, pelo número original das opções. */
  order: number[] | undefined;
  /** Número original da opção respondida. */
  picked: number | undefined;
  resultId: string;
  /** Falso enquanto o segundo caso está em aberto: entregar a certa aqui responderia por ele. */
  showCorrect: boolean;
  /** Mostra o porquê também para quem errou. */
  showWhy?: boolean;
  onAnswer: (option: number) => void;
}) {
  const t = useMessages(lessonMessages);
  const [choice, setChoice] = useState<number>();
  const { options } = question;
  const answered = picked !== undefined;
  const marked = picked ?? choice;
  // O grupo de rádio anda pela posição na tela; o que se guarda é o número original.
  const position = marked === undefined ? undefined : order.indexOf(marked) + 1;
  const answer = answered ? options[picked - 1] : undefined;
  return (
    <div className={`${styles.block} ${styles.appear}`}>
      <div className={styles.label}>
        <Icon name="recall" />
        {label}
      </div>
      <h3 id={`${resultId}-pergunta`} className={styles.question}><CodeText>{question.question}</CodeText></h3>
      <div
        role="radiogroup"
        aria-labelledby={`${resultId}-pergunta`}
        className={exerciseStyles.options}
        onKeyDown={(event) => {
          if (!answered) onRadioKeyDown(event, position, order.length, (at) => setChoice(order[at - 1]));
        }}
      >
        {order.map((number, index) => {
          const option = options[number - 1];
          const isPicked = picked === number;
          const mark = isPicked && !option?.correct ? "miss" : answered && showCorrect && option?.correct ? "ok" : null;
          const tag = isPicked ? (mark === "ok" ? t.exercise.yourChoiceCorrect : t.exercise.yourChoice) : mark ? t.exercise.correct : null;
          return (
            <button
              key={number}
              type="button"
              role="radio"
              aria-checked={marked === number}
              tabIndex={radioTabIndex(index + 1, position)}
              disabled={answered}
              className={`${exerciseStyles.option} ${mark === "ok" ? exerciseStyles.expected : ""}`}
              onClick={() => setChoice(number)}
            >
              <Icon name={mark ?? (marked === number ? "circleDot" : "circle")} />
              <span className={exerciseStyles.optionLabel}><CodeText>{option?.text ?? ""}</CodeText></span>
              {tag ? <span className={exerciseStyles.tag} style={{ color: `var(--${mark})` }}>{tag}</span> : null}
            </button>
          );
        })}
      </div>
      {answer ? (
        // O foco entra aqui depois de conferir: o leitor de tela diz o resultado e lê a explicação.
        <div
          id={resultId}
          role="group"
          tabIndex={-1}
          aria-labelledby={`${resultId}-titulo`}
          aria-describedby={`${resultId}-texto`}
          className={`${styles.result} ${styles.appear}`}
        >
          <p id={`${resultId}-titulo`} className={styles.verdict}>{answer.correct ? t.steps.right : t.steps.wrong}</p>
          <div id={`${resultId}-texto`} className={styles.resultText}>
            {answer.repair ? <Markdown highlight>{answer.repair}</Markdown> : null}
            {answer.correct || showWhy ? <Markdown highlight>{question.why}</Markdown> : null}
          </div>
        </div>
      ) : (
        <div>
          <Button variant="primary" className={styles.submit} disabled={choice === undefined} onClick={() => choice !== undefined && onAnswer(choice)}>
            {t.steps.submit}
          </Button>
        </div>
      )}
    </div>
  );
}
