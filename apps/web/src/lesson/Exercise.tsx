import type { PublicLesson, SubmitExerciseResponse } from "@tino/core";
import { useEffect, useRef, useState } from "react";
import { GradedAnswer } from "../assessment/GradedAnswer.tsx";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./Exercise.module.css";
import { ExerciseResult } from "./ExerciseResult.tsx";
import { exerciseKinds } from "./kinds.ts";
import { useSubmitExercise } from "./useSubmitExercise.ts";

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
  const [result, setResult] = useState<SubmitExerciseResponse>();
  const [rubricOpen, setRubricOpen] = useState(false);
  const startedAt = useRef(Date.now());
  const submitExercise = useSubmitExercise({ courseId, lessonId });
  const rubric = result?.rubric;
  const locked = result !== undefined;
  const graded = result?.assessment;
  const hasField = answerLabel !== undefined || options === undefined;

  function submit() {
    if (locked || submitExercise.isPending) return;
    submitExercise.mutate(
      { ...(option ? { option } : {}), text: text.trim(), elapsedMs: Date.now() - startedAt.current },
      {
        onSuccess: (data) => {
          setResult(data);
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

  useHotkey(["r", "R"], () => {
    if (rubric) setRubricOpen((open) => !open);
  });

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
      {graded ? <ExerciseResult assessment={graded} /> : null}
      {options ? (
        <div role="radiogroup" aria-label="Opções" className={styles.options}>
          {options.map((label, index) => {
            const number = index + 1;
            const isExpected = rubric?.expectedOption === number;
            const isChosen = graded?.option?.chosen === number;
            const mark = !locked ? null : isChosen && !isExpected ? "miss" : isExpected ? "ok" : null;
            const tag = isChosen ? (isExpected ? "Sua escolha · certa" : "Sua escolha") : isExpected ? "Certa" : null;
            return (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={option === number}
                disabled={locked}
                className={`${styles.option} ${locked && isExpected ? styles.expected : ""} ${locked && isChosen && !isExpected ? styles.chosenWrong : ""}`}
                onClick={() => setOption(number)}
              >
                <Icon name={mark ?? (option === number ? "circleDot" : "circle")} />
                <span className={styles.optionLabel}>{label}</span>
                {tag ? <span className={styles.tag} style={{ color: `var(--${mark})` }}>{tag}</span> : null}
                {locked ? null : <Kbd>{number}</Kbd>}
              </button>
            );
          })}
        </div>
      ) : null}
      {hasField && !(graded && graded.criteria.length > 0) ? (
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{answerLabel ?? "Sua resposta"}</span>
          {options ? (
            <input type="text" className={styles.input} value={text} readOnly={locked} onChange={(e) => setText(e.target.value)} />
          ) : (
            <textarea className={styles.textarea} rows={5} value={text} readOnly={locked} onChange={(e) => setText(e.target.value)} />
          )}
        </label>
      ) : null}
      {graded && graded.criteria.length > 0 ? <GradedAnswer text={graded.answer.text} criteria={graded.criteria} /> : null}
      {rubric && graded ? (
        <details open={rubricOpen} onToggle={(e) => setRubricOpen(e.currentTarget.open)} className={styles.rubric}>
          <summary className={styles.rubricSummary}>
            <Icon name="lesson" />
            Resposta esperada
            <Kbd>R</Kbd>
          </summary>
          <div className={styles.rubricBody}>
            {rubric.expectedOption && options ? <p className={styles.rubricOption}>{options[rubric.expectedOption - 1]}</p> : null}
            {graded.criteria.length === 0 ? (
              <ul className={styles.criteria}>
                {rubric.criteria.map((criterion) => (
                  <li key={criterion}>{criterion}</li>
                ))}
              </ul>
            ) : null}
            {rubric.explanation ? <Markdown>{rubric.explanation}</Markdown> : null}
          </div>
        </details>
      ) : (
        <div className={styles.actions}>
          <Button variant="primary" onClick={submit} disabled={submitExercise.isPending}>
            Enviar resposta <Kbd>Ctrl Enter</Kbd>
          </Button>
        </div>
      )}
      {submitExercise.isError ? <p className={styles.note}>Não foi possível enviar a resposta. Tente de novo.</p> : null}
    </section>
  );
}
