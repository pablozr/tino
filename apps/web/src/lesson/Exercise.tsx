import type { Confidence, PublicLesson, SubmitExerciseResponse } from "@tino/core";
import { useEffect, useId, useRef, useState } from "react";
import { serverReason } from "../api/client.ts";
import { ConfidenceButtons } from "../assessment/ConfidenceButtons.tsx";
import { GradedAnswer } from "../assessment/GradedAnswer.tsx";
import { useMessages } from "../language/language.ts";
import { useProviderLogin } from "../settings/providerLogin.ts";
import { keepDraft, readDraft } from "../tutor/draftStore.ts";
import { LoginSteps } from "../tutor/LoginSteps.tsx";
import { Button } from "../ui/Button.tsx";
import { CodeText } from "../ui/CodeText.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { focusRadio, onRadioKeyDown, radioTabIndex } from "../ui/radioGroup.ts";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./Exercise.module.css";
import { ExerciseResult } from "./ExerciseResult.tsx";
import { FollowUpQuestion } from "./FollowUpQuestion.tsx";
import { exerciseKinds } from "./kinds.ts";
import { lessonMessages } from "./messages.ts";
import { ReasoningSteps } from "./ReasoningSteps.tsx";
import { useAnswerFollowUp } from "./useAnswerFollowUp.ts";
import { useSubmitExercise } from "./useSubmitExercise.ts";

export function Exercise({
  courseId,
  lessonId,
  exercise,
  optionOrder,
  result,
}: {
  courseId: string;
  lessonId: string;
  exercise: PublicLesson["exercise"];
  /** Números originais das opções na ordem em que aparecem. Só a tela usa a posição; guardar e enviar usam o original. */
  optionOrder?: number[] | undefined;
  result: SubmitExerciseResponse | null;
}) {
  const t = useMessages(lessonMessages);
  const { options, answerLabel } = exercise;
  const kind = exerciseKinds[exercise.kind];
  // Rascunho: sair da aula e voltar mantém o que foi escrito; o envio bem-sucedido limpa (useSubmitExercise).
  const draftKey = `exercise:${courseId}/${lessonId}`;
  const [option, setOptionState] = useState<number | undefined>(() => Number(readDraft(`${draftKey}/option`)) || undefined);
  const [text, setTextState] = useState(() => readDraft(draftKey));
  const setOption = (value: number) => {
    setOptionState(value);
    keepDraft(`${draftKey}/option`, String(value));
  };
  const [unknown, setUnknownState] = useState(() => readDraft(`${draftKey}/unknown`) !== "");
  const setUnknown = (value: boolean) => {
    setUnknownState(value);
    keepDraft(`${draftKey}/unknown`, value ? "1" : "");
  };
  const setText = (value: string) => {
    setTextState(value);
    keepDraft(draftKey, value);
  };
  const [rubricOpen, setRubricOpen] = useState(false);
  const startedAt = useRef(Date.now());
  const optionsRef = useRef<HTMLDivElement>(null);
  const submitExercise = useSubmitExercise({ courseId, lessonId });
  const answerFollowUp = useAnswerFollowUp({ courseId, lessonId });
  const claude = useProviderLogin("claude", true);
  const rubric = result?.rubric;
  // Os critérios já corrigidos aparecem em GradedAnswer: sem opção esperada, a resposta recolhida ficaria vazia.
  const hasExpected = rubric?.expectedOption !== undefined || (result?.assessment.criteria.length ?? 0) === 0;
  const locked = result !== null;
  const graded = result?.assessment;
  const followUp = graded?.followUp;
  // A pergunta sobre o raciocínio em aberto esconde a correção até o aluno responder ou pular.
  const question = graded?.status === "corrigida" && followUp?.reply === undefined && followUp?.skipped !== true ? (followUp?.question ?? null) : null;
  // A resposta é gravada antes de corrigida: até a correção chegar, nada se revela, porque ela ainda pode trazer a pergunta.
  const grading = graded?.status === "pendente" && submitExercise.isPending;
  const reveal = graded !== undefined && question === null && !grading;
  const picked = graded?.answer.option ?? option;
  const shownText = graded ? graded.answer.text : text;
  const order = optionOrder ?? (options ?? []).map((_, index) => index + 1);
  const pickedPosition = order.indexOf(picked ?? 0) + 1 || undefined;
  // Escolha pede a opção marcada, mesmo com "Não sei explicar": o que dá para não saber é o porquê.
  const missingOption = options !== undefined && pickedPosition === undefined;
  const missingText = !unknown && text.trim() === "";
  const canSend = !missingOption && !missingText;
  const sendHint = missingOption ? (missingText ? t.exercise.chooseAndExplainFirst : t.exercise.chooseFirst) : t.exercise.explainFirst;
  const hintId = useId();
  const hasCriteria = (graded?.criteria.length ?? 0) > 0;
  // Card 395: correção pendente não esconde o que falta. Com login ausente ou vencido, mostra os passos do Claude Code
  // e deixa tentar de novo depois do login, sem reiniciar o app.
  const pending = graded?.status === "pendente";
  const followUpPending = reveal && followUp?.reply?.verdict === null;
  const loginMissing = claude.state === "desconectado" || claude.state === "naoInstalado";
  const loginHelp = (pending || followUpPending) && (result?.gradingError === "auth" || loginMissing);
  // Depois de enviar, o foco segue para o que apareceu (pergunta ou nota), e não cai no corpo da página.
  const focusNext = useRef(false);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!focusNext.current) return;
    const target = question !== null ? questionRef.current : reveal ? resultRef.current : null;
    if (!target) return;
    focusNext.current = false;
    target.focus();
  }, [question, reveal, graded?.status, followUp?.reply?.verdict]);

  function submit(confidence: Confidence) {
    if (locked || submitExercise.isPending) return;
    focusNext.current = true;
    submitExercise.mutate({ ...(option ? { option } : {}), text: unknown ? "" : text.trim(), elapsedMs: Date.now() - startedAt.current, confidence });
  }

  function retryGrade() {
    if (!graded || graded.status !== "pendente" || submitExercise.isPending) return;
    focusNext.current = true;
    submitExercise.mutate({
      ...(graded.answer.option !== undefined ? { option: graded.answer.option } : {}),
      text: graded.answer.text,
      elapsedMs: graded.elapsedMs ?? 0,
      confidence: graded.answer.confidence ?? "acho",
    });
  }

  function retryFollowUp(reply: string) {
    if (answerFollowUp.isPending) return;
    focusNext.current = true;
    answerFollowUp.mutate({ text: reply });
  }

  useHotkey(
    order.map((_, index) => String(index + 1)),
    (event) => {
      if (locked) return;
      setOption(order[Number(event.key) - 1]!);
      focusRadio(optionsRef.current, Number(event.key));
    },
  );

  useHotkey(["r", "R"], () => {
    if (rubric && reveal) setRubricOpen((open) => !open);
  });

  return (
    <section id="exercicio" aria-label={t.exercise.title} className={styles.exercise}>
      <div className={styles.kind}>
        <Icon name={kind.icon} />
        <span>{t.kinds[exercise.kind]}</span>
      </div>
      <h2 className={styles.prompt}><CodeText>{exercise.prompt}</CodeText></h2>
      {exercise.context ? (
        <div className={styles.context}>
          <Markdown highlight>{exercise.context}</Markdown>
        </div>
      ) : null}
      {question !== null ? (
        <>
          <FollowUpQuestion
            question={question}
            draftKey={`${draftKey}/followup`}
            pending={answerFollowUp.isPending}
            ref={questionRef}
            onSend={(reply) => {
              focusNext.current = true;
              answerFollowUp.mutate({ text: reply }, { onSuccess: () => keepDraft(`${draftKey}/followup`, "") });
            }}
            onSkip={() => {
              focusNext.current = true;
              answerFollowUp.mutate({ skip: true }, { onSuccess: () => keepDraft(`${draftKey}/followup`, "") });
            }}
          />
          {answerFollowUp.isError ? <p role="alert" className={styles.note}>{serverReason(answerFollowUp.error) ?? t.sendError}</p> : null}
        </>
      ) : null}
      {reveal ? (
        <>
          {followUp ? <ReasoningSteps followUp={followUp} reason={answerFollowUp.data?.followUpReason} /> : null}
          <ExerciseResult ref={resultRef} assessment={graded} />
          {pending || followUpPending ? (
            <div className={styles.pendingHelp}>
              {loginHelp ? <LoginSteps /> : null}
              {pending ? (
                <Button variant="outline" onClick={retryGrade}>{t.result.retry}</Button>
              ) : followUp?.reply ? (
                <Button variant="outline" disabled={answerFollowUp.isPending} onClick={() => retryFollowUp(followUp.reply?.text ?? "")}>
                  {answerFollowUp.isPending ? t.result.retrying : t.result.retry}
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
      {options ? (
        <div
          ref={optionsRef}
          role="radiogroup"
          aria-label={t.exercise.options}
          aria-required={locked ? undefined : true}
          aria-describedby={!locked && missingOption ? hintId : undefined}
          className={styles.options}
          onKeyDown={(event) => {
            if (!locked) onRadioKeyDown(event, pickedPosition, order.length, (position) => setOption(order[position - 1]!));
          }}
        >
          {order.map((number, index) => {
            const position = index + 1;
            const label = options[number - 1];
            const isExpected = reveal && rubric?.expectedOption === number;
            const isChosen = reveal && graded?.option?.chosen === number;
            const mark = isChosen && !isExpected ? "miss" : isExpected ? "ok" : null;
            const tag = isChosen ? (isExpected ? t.exercise.yourChoiceCorrect : t.exercise.yourChoice) : isExpected ? t.exercise.correct : null;
            return (
              <button
                key={number}
                type="button"
                role="radio"
                aria-checked={picked === number}
                tabIndex={radioTabIndex(position, pickedPosition)}
                aria-keyshortcuts={locked ? undefined : String(position)}
                disabled={locked}
                className={`${styles.option} ${mark === "ok" ? styles.expected : ""} ${mark === "miss" ? styles.chosenWrong : ""}`}
                onClick={() => setOption(number)}
              >
                <Icon name={mark ?? (picked === number ? "circleDot" : "circle")} />
                <span className={styles.optionLabel}><CodeText>{label ?? ""}</CodeText></span>
                {tag ? <span className={styles.tag} style={{ color: `var(--${mark})` }}>{tag}</span> : null}
                {locked ? null : <Kbd hidden>{position}</Kbd>}
              </button>
            );
          })}
        </div>
      ) : null}
      {(reveal && hasCriteria) || (locked && shownText.trim() === "") ? null : (
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{answerLabel ?? (options ? t.exercise.whyChoice : t.exercise.yourAnswer)}</span>
          <textarea className={styles.textarea} rows={options ? 3 : 5} value={shownText} aria-describedby={locked || canSend ? undefined : hintId} readOnly={locked} disabled={!locked && unknown} onChange={(e) => setText(e.target.value)} />
        </label>
      )}
      {locked ? null : (
        <label className={styles.unknown}>
          <input type="checkbox" checked={unknown} onChange={(e) => setUnknown(e.target.checked)} />
          {t.exercise.cannotExplain}
        </label>
      )}
      {reveal && hasCriteria ? <GradedAnswer text={graded.answer.text} criteria={graded.criteria} /> : null}
      {reveal && graded.status === "corrigida" && rubric?.explanation ? (
        <section className={styles.why}>
          <h3 className={styles.whyTitle}>{t.exercise.why}</h3>
          <Markdown highlight>{rubric.explanation}</Markdown>
        </section>
      ) : null}
      {reveal && rubric && hasExpected ? (
        <details open={rubricOpen} onToggle={(e) => setRubricOpen(e.currentTarget.open)} className={styles.rubric}>
          <summary className={styles.rubricSummary} aria-keyshortcuts="R">
            <Icon name="lesson" />
            {t.exercise.expectedAnswer}
            <Kbd hidden>R</Kbd>
          </summary>
          <div className={styles.rubricBody}>
            {rubric.expectedOption && options ? <p className={styles.rubricOption}><CodeText>{options[rubric.expectedOption - 1] ?? ""}</CodeText></p> : null}
            {hasCriteria ? null : (
              <ul className={styles.criteria}>
                {rubric.criteria.map((criterion) => (
                  <li key={criterion}><CodeText>{criterion}</CodeText></li>
                ))}
              </ul>
            )}
          </div>
        </details>
      ) : null}
      {locked ? null : (
        <div className={styles.actions}>
          <ConfidenceButtons disabled={!canSend} pending={submitExercise.isPending} onPick={submit} />
          {canSend ? null : <p id={hintId} className={styles.note}>{sendHint}</p>}
        </div>
      )}
      {grading ? <p role="status" className={styles.note}>{t.result.retrying}</p> : null}
      {submitExercise.isError && graded?.status !== "corrigida" ? <p role="alert" className={styles.note}>{serverReason(submitExercise.error) ?? t.sendError}</p> : null}
    </section>
  );
}
