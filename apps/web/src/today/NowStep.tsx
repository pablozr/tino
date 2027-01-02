import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { OverviewCourse } from "@tino/core";
import { type ReactNode, type RefObject, useEffect, useSyncExternalStore } from "react";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { markRevisited } from "../lesson/revisit.ts";
import { useLessonPart } from "../lesson/useLessonPart.ts";
import { Button } from "../ui/Button.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { todayMessages } from "./messages.ts";
import { reasonText, stepHref } from "./next-step.ts";
import { runningPollMs } from "../tutor/useConversation.ts";
import { cancelPreparation, dismissFailure, dismissPreparation, getPreparation, preparationQuery, prepareLesson, sameLesson, subscribePreparation } from "./preparation.ts";
import { LessonPhrase, lessonNumber, StepPhrase } from "./StepPhrase.tsx";
import styles from "./TodayScreen.module.css";

type WorkStep = Parameters<typeof reasonText>[0];

/** A escrita em andamento (ou recém-terminada): a pedida nesta janela ou a que segue no servidor. */
export function usePreparation() {
  const local = useSyncExternalStore(subscribePreparation, getPreparation, getPreparation);
  const saved = useQuery({
    ...preparationQuery,
    // A escrita pedida aqui também consulta: só o servidor sabe se ela pesquisa na web.
    refetchInterval: ({ state }) => (local?.state === "writing" || state.data?.preparation?.state === "writing" ? runningPollMs : false),
  }).data?.preparation;
  const outdated = local !== null && local.state !== "writing" && saved?.state === "writing";
  useEffect(() => {
    if (outdated) dismissPreparation();
  }, [outdated]);
  const shown = (outdated ? null : local) ?? saved;
  if (!shown) return null;
  return { ...shown, researching: shown.state === "writing" && saved?.researching === true && sameLesson(saved.lessonRef, shown.lessonRef) };
}

/** A única coisa a fazer agora: o que é, quanto leva, por quê e um botão, que o Enter também aciona. */
export function NowStep({
  step,
  courses,
  headingRef,
  short = false,
  finished = null,
  secondary,
}: {
  step: WorkStep;
  courses: OverviewCourse[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** O passo de quem tem pouco tempo: numa aula, só uma parte dela. */
  short?: boolean;
  /** O estudo em foco que acabou, quando a aula é de outro estudo. */
  finished?: string | null;
  /** Ação discreta ao lado do botão. */
  secondary?: ReactNode;
}) {
  const text = todayMessages[useLanguage()];
  const queryClient = useQueryClient();
  const preparation = usePreparation();
  const own = preparation && (step.kind === "prepare_lesson" || step.kind === "start_lesson") && sameLesson(preparation.lessonRef, step.lessonRef) ? preparation : null;
  const writing = own?.state === "writing";
  const ready = own?.state === "done";
  const failed = own?.state === "failed" && step.kind === "prepare_lesson";
  // Gravada, a aula já pode começar, mesmo que o passo novo ainda não tenha chegado do servidor.
  const shown: WorkStep = ready && step.kind === "prepare_lesson" ? { ...step, kind: "start_lesson", minutes: step.minutes ?? 1, reason: { ...step.reason, code: "next_lesson" } } : step;
  // Uma aula por vez: com outra sendo escrita, esta espera.
  const blocked = shown.kind === "prepare_lesson" && preparation?.state === "writing" && !writing;

  const part = useLessonPart(shown.kind === "start_lesson" ? shown.lessonRef : null);
  const started = part?.started === true;

  function act() {
    if (writing || blocked) return;
    if (shown.kind === "prepare_lesson") {
      void prepareLesson(shown, queryClient);
      return;
    }
    if (ready) dismissPreparation();
    location.hash = stepHref(shown);
  }

  useHotkey(["Enter"], (event) => {
    // Tecla segurada não conta: o Enter que pediu o preparo não pode começar outra coisa.
    if (!event.repeat) act();
  });

  return (
    <section aria-label={text.title} className={styles.now}>
      <h2 ref={headingRef} tabIndex={-1} className={styles.title}>
        <StepPhrase step={shown} courses={courses} />
      </h2>
      {own && !failed ? (
        <div className={styles.reason}>
          {/* O mesmo elemento do começo ao fim: o leitor de tela ouve a troca de "escrevendo" para "pronta". */}
          <p role="status">{ready ? text.lessonReady : own.researching ? text.researchingStatus : text.writingStatus}</p>
          {writing ? <p>{text.writingStay}</p> : null}
        </div>
      ) : (
        <div className={styles.reason}>
          {finished !== null && "courseTitle" in shown ? (
            <p>
              {text.finishedTitle} <span lang={contentLang(finished)}>{finished}</span>. {text.otherCourse} <span lang={contentLang(shown.courseTitle, shown.title)}>{shown.courseTitle}</span>.
            </p>
          ) : null}
          {failed ? <p role="alert" className={styles.failure}>{own.error ?? text.connectionLost}</p> : null}
          <p>
            {/* O tempo estimado é o da aula inteira: no meio dela, ou fazendo só uma parte, ele engana. */}
            {shown.minutes !== null && !started && !(short && part) ? `${text.about(shown.minutes)} ` : ""}
            <Reason step={shown} part={part} short={short} />
          </p>
          {blocked ? <p>{text.oneAtATime}</p> : null}
        </div>
      )}
      <div className={styles.actions}>
        {writing ? (
          <Button variant="outline" onClick={() => cancelPreparation(own.lessonRef, queryClient)}>
            {text.cancel}
          </Button>
        ) : (
          <Button variant="primary" aria-keyshortcuts="Enter" aria-disabled={blocked || undefined} onClick={act}>
            {failed ? text.tryAgain : text.actions[started ? "continue_lesson" : shown.kind]} <Kbd hidden>Enter</Kbd>
          </Button>
        )}
        {secondary}
      </div>
    </section>
  );
}

/** Por que este passo. O nome do erro é conteúdo do estudo e segue o idioma dele. */
function Reason({ step, part, short }: { step: WorkStep; part: ReturnType<typeof useLessonPart>; short: boolean }) {
  const text = todayMessages[useLanguage()];
  if (step.kind === "revisit_lesson" && step.reason.mistake !== null) {
    return <>{text.reasons.weakBaseMistake} “<span lang={contentLang(step.reason.mistake, step.courseTitle)}>{step.reason.mistake}</span>”.</>;
  }
  if (short && (step.kind === "start_lesson" || step.kind === "continue_lesson" || step.kind === "prepare_lesson")) {
    if (!part) return text.shortLesson;
    return part.finished ? text.shortExercise : text.shortPart(part.at, part.total);
  }
  return part?.started && part.finished ? text.reasons.onlyExercise : reasonText(step, text);
}

/** A saída de quem não quer reler: a aula nova. Vale como releitura, para o pedido não voltar. */
export function SkipRevisit({ step, onSkip }: { step: Extract<WorkStep, { kind: "revisit_lesson" }>; onSkip: () => void }) {
  const text = todayMessages[useLanguage()];
  return (
    <Button
      onClick={() => {
        markRevisited(step.lessonRef, step.reason.wrongAt);
        // Ainda não escrita, a aula nova se prepara nesta mesma tela.
        if (step.before.kind === "start_lesson") location.hash = stepHref(step.before);
        else onSkip();
      }}
    >
      {text.skipRevisit(lessonNumber(step.before.lessonRef))}
    </Button>
  );
}

/** Dia livre: nada combinado. O passo vira uma oferta, com botão neutro e sem atalho. */
export function FreeDay({ step, courses, headingRef, secondary }: { step: WorkStep | null; courses: OverviewCourse[]; headingRef: RefObject<HTMLHeadingElement | null>; secondary?: ReactNode }) {
  const text = todayMessages[useLanguage()];
  const queryClient = useQueryClient();
  const started = useLessonPart(step?.kind === "start_lesson" ? step.lessonRef : null)?.started === true;
  const reviewing = step?.kind === "review" || step?.kind === "continue_review";
  // Uma aula por vez, como no passo de dia combinado.
  const blocked = usePreparation()?.state === "writing" && step?.kind === "prepare_lesson";
  return (
    <section aria-label={text.title} className={styles.now}>
      <h2 ref={headingRef} tabIndex={-1} className={styles.title}>{text.freeDay}</h2>
      {step ? (
        <>
          <div className={styles.reason}>
            <p>
              {reviewing ? text.freeReview : step.kind === "revisit_lesson" ? text.freeRevisit : text.freeLesson} <StepPhrase step={step} courses={courses} />
              {step.minutes !== null && !started ? <span className={styles.count}> · {step.minutes} min</span> : null}
            </p>
            {blocked ? <p>{text.oneAtATime}</p> : null}
          </div>
          <div className={styles.actions}>
            <Button
              variant="outline"
              aria-disabled={blocked || undefined}
              onClick={() => {
                if (blocked) return;
                if (step.kind === "prepare_lesson") void prepareLesson(step, queryClient);
                else location.hash = stepHref(step);
              }}
            >
              {text.actions[started ? "continue_lesson" : step.kind]}
            </Button>
            {secondary}
          </div>
        </>
      ) : null}
    </section>
  );
}

/** A escrita de uma aula que não é o passo de agora: uma linha, para não sumir de vista nem do alcance. */
export function PreparationLine() {
  const text = todayMessages[useLanguage()];
  const queryClient = useQueryClient();
  const preparation = usePreparation();
  if (!preparation) return null;
  const { state, lessonRef } = preparation;
  return (
    <div className={styles.preparation}>
      <p role={state === "failed" ? "alert" : "status"}>
        <LessonPhrase lead={state === "writing" ? text.writing : state === "done" ? text.ready : text.notWritten} lesson={preparation} />
        {state === "failed" ? <>. <span className={styles.failure}>{preparation.error ?? text.connectionLost}</span></> : null}
      </p>
      {state === "done" ? (
        <a href={routeHref({ screen: "lesson", ...lessonRef, from: "today" })} onClick={dismissPreparation}>
          {text.actions.start_lesson}
        </a>
      ) : null}
      <Button
        onClick={() => {
          if (state === "writing") cancelPreparation(lessonRef, queryClient);
          else if (state === "failed") dismissFailure(lessonRef, queryClient);
          else dismissPreparation();
        }}
      >
        {state === "writing" ? text.cancel : text.dismiss}
      </Button>
    </div>
  );
}
