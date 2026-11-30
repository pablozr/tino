import type { PublicLesson, Rubric } from "@tino/core";
import { useEffect, useState } from "react";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./Exercise.module.css";
import { exerciseKinds } from "./kinds.ts";
import { useReveal } from "./useReveal.ts";

export function Exercise({
  courseId,
  lessonId,
  exercise,
  onRevealed,
}: {
  courseId: string;
  lessonId: string;
  exercise: PublicLesson["exercise"];
  onRevealed: () => void;
}) {
  const { options, answerLabel } = exercise;
  const kind = exerciseKinds[exercise.kind];
  const [option, setOption] = useState<number>();
  const [text, setText] = useState("");
  const [rubric, setRubric] = useState<Rubric>();
  const reveal = useReveal({ courseId, lessonId });
  const locked = rubric !== undefined;
  const hasField = answerLabel !== undefined || options === undefined;

  function submit() {
    if (locked || reveal.isPending) return;
    reveal.mutate(
      { ...(option ? { option } : {}), ...(text.trim() ? { text: text.trim() } : {}) },
      {
        onSuccess: (data) => {
          setRubric(data.rubric);
          onRevealed();
        },
      },
    );
  }

  useHotkey(
    (options ?? []).map((_, index) => String(index + 1)),
    (event) => {
      if (!locked) setOption(Number(event.key));
    },
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <section id="exercicio" aria-label="Exercício" className={styles.exercise}>
      <div className={styles.kind}>
        <Icon name={kind.icon} />
        <span>{kind.label}</span>
      </div>
      <h2 className={styles.prompt}>{exercise.prompt}</h2>
      {exercise.context ? (
        <div className={styles.context}>
          <Markdown>{exercise.context}</Markdown>
        </div>
      ) : null}
      {options ? (
        <div role="radiogroup" aria-label="Opções" className={styles.options}>
          {options.map((label, index) => {
            const number = index + 1;
            const expected = rubric?.expectedOption === number;
            return (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={option === number}
                disabled={locked}
                className={`${styles.option} ${expected ? styles.expected : ""}`}
                onClick={() => setOption(number)}
              >
                <Icon name={option === number ? "circleDot" : "circle"} />
                <span className={styles.optionLabel}>{label}</span>
                <Kbd>{number}</Kbd>
              </button>
            );
          })}
        </div>
      ) : null}
      {hasField ? (
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{answerLabel ?? "Sua resposta"}</span>
          {options ? (
            <input type="text" className={styles.input} value={text} readOnly={locked} onChange={(e) => setText(e.target.value)} />
          ) : (
            <textarea className={styles.textarea} rows={5} value={text} readOnly={locked} onChange={(e) => setText(e.target.value)} />
          )}
        </label>
      ) : null}
      {rubric ? (
        <div className={styles.rubric} aria-label="Régua">
          <h3 className={styles.rubricTitle}>Resposta esperada</h3>
          {rubric.expectedOption && options ? <p className={styles.rubricOption}>{options[rubric.expectedOption - 1]}</p> : null}
          <ul className={styles.criteria}>
            {rubric.criteria.map((criterion) => (
              <li key={criterion}>{criterion}</li>
            ))}
          </ul>
          {rubric.explanation ? <Markdown>{rubric.explanation}</Markdown> : null}
        </div>
      ) : (
        <div className={styles.actions}>
          <Button variant="primary" onClick={submit} disabled={reveal.isPending}>
            Mostrar a régua <Kbd>Ctrl Enter</Kbd>
          </Button>
          <span className={styles.note}>Nesta fase não há nota: compare sua resposta com a régua.</span>
        </div>
      )}
      {reveal.isError ? <p className={styles.note}>Não foi possível mostrar a régua. Tente de novo.</p> : null}
    </section>
  );
}
