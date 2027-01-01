import { useQueryClient } from "@tanstack/react-query";
import type { OverviewCourse } from "@tino/core";
import { type RefObject, useSyncExternalStore } from "react";
import { routeHref } from "../app/routes.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { todayMessages } from "./messages.ts";
import { reasonText, stepHref } from "./next-step.ts";
import { cancelPreparation, dismissPreparation, getPreparation, prepareLesson, sameLesson, subscribePreparation } from "./preparation.ts";
import { LessonPhrase, StepPhrase } from "./StepPhrase.tsx";
import styles from "./TodayScreen.module.css";

type WorkStep = Parameters<typeof reasonText>[0];

/** A escrita em andamento (ou recém-terminada) da aula deste passo. */
export function usePreparation() {
  return useSyncExternalStore(subscribePreparation, getPreparation, getPreparation);
}

/** A única coisa a fazer agora: o que é, quanto leva, por quê e um botão, que o Enter também aciona. */
export function NowStep({ step, courses, headingRef }: { step: WorkStep; courses: OverviewCourse[]; headingRef: RefObject<HTMLHeadingElement | null> }) {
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
          <p role="status">{ready ? text.lessonReady : text.writingStatus}</p>
          {writing ? <p>{text.writingStay}</p> : null}
        </div>
      ) : (
        <div className={styles.reason}>
          {failed ? <p role="alert" className={styles.failure}>{own.error ?? text.connectionLost}</p> : null}
          <p>
            {shown.minutes !== null ? `${text.about(shown.minutes)} ` : ""}
            {reasonText(shown, text)}
          </p>
          {blocked ? <p>{text.oneAtATime}</p> : null}
        </div>
      )}
      <div className={styles.actions}>
        {writing ? (
          <Button variant="outline" onClick={cancelPreparation}>
            {text.cancel}
          </Button>
        ) : (
          <Button variant="primary" aria-keyshortcuts="Enter" aria-disabled={blocked || undefined} onClick={act}>
            {failed ? text.tryAgain : text.actions[shown.kind]} <Kbd hidden>Enter</Kbd>
          </Button>
        )}
      </div>
    </section>
  );
}

/** A escrita de uma aula que não é o passo de agora: uma linha, para não sumir de vista nem do alcance. */
export function PreparationLine() {
  const text = todayMessages[useLanguage()];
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
      <Button onClick={state === "writing" ? cancelPreparation : dismissPreparation}>{state === "writing" ? text.cancel : text.dismiss}</Button>
    </div>
  );
}
