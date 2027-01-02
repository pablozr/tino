import type { DirectionOption, DirectionView, DirectionsResponse } from "@tino/core";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { routeHref } from "../app/routes.ts";
import { useLanguage } from "../language/language.ts";
import { todayMessages } from "../today/messages.ts";
import { prepareLesson, sameLesson } from "../today/preparation.ts";
import { useFocusCourse } from "../today/useFocusCourse.ts";
import { usePreparation } from "../today/NowStep.tsx";
import { Button } from "../ui/Button.tsx";
import { BriefConsent, BriefQuestion } from "./BriefForm.tsx";
import { cancelDirectionRun, consentStep, dismissDirectionFailure, openForm, startChoice, startResearch } from "./direction-run.ts";
import { changesPlan, DirectionChanges, DirectionList, DirectionOptionView } from "./DirectionResult.tsx";
import styles from "./DirectionScreen.module.css";
import { fullDate } from "./format.ts";
import { directionMessages } from "./messages.ts";
import { TrialClosing, useCloseTrial } from "./TrialClosing.tsx";
import { useDirectionRun } from "./useDirections.ts";

/** A direção em teste: o que falta para começar, com um botão por pendência, e o próprio teste. */
function ChosenDirection({ view, today, routineReady, week, onChoose }: {
  view: DirectionView;
  today: string;
  /** A semana já está combinada (ou a pessoa deixou para depois): o próximo passo é Agora. */
  routineReady: boolean;
  /** A semana, logo abaixo da direção enquanto não há dias combinados. */
  week: ReactNode;
  onChoose: (view: DirectionView, option: DirectionOption) => void;
}) {
  const language = useLanguage();
  const text = directionMessages[language];
  const { queryClient } = useDirectionRun();
  const preparation = usePreparation();
  const focus = useFocusCourse();
  const close = useCloseTrial(view);
  const option = view.directions.find((direction) => direction.id === view.chosen?.directionId);
  if (!option || !view.chosen || !view.steps) return null;
  const { courseId, closed } = view.chosen;
  const undecided = closed && closed.outcome !== "continue" ? closed.outcome : null;
  const { course, focus: inFocus, firstLesson } = view.steps;
  const lessonRef = firstLesson ? { courseId, lessonId: firstLesson.lessonId } : null;
  const written = lessonRef && preparation && sameLesson(preparation.lessonRef, lessonRef) ? preparation : null;
  // O servidor escreve uma aula por vez.
  const blocked = preparation?.state === "writing" && !written;
  return (
    <>
      {view.trialClosing ? <TrialClosing closing={view.trialClosing} /> : (
        <div className={styles.status}>
          {view.trialEnd ? (
            <p>
              {view.trialEnd < today ? text.chosen.ended(fullDate(view.trialEnd, language)) : text.chosen.until(fullDate(view.trialEnd, language))}
              {closed ? ` ${text.chosen.decided[closed.outcome]}` : null}
            </p>
          ) : null}
          {/* Quem decidiu ajustar ou trocar não segue nesta direção: nada dela é o próximo passo. */}
          {undecided ? (
            <div className={styles.actions}>
              {undecided === "adjust" ? <Button variant="outline" onClick={() => openForm(0, true, view.brief, null)}>{text.chosen.adjust}</Button> : null}
              <Button variant="outline" aria-disabled={close.pending || undefined} onClick={() => close.answer("continue")}>{text.chosen.keep}</Button>
            </div>
          ) : (
            <>
              {!course ? <p>{text.chosen.noCourse}</p> : null}
              {course && !inFocus ? <p>{text.chosen.notFocus}</p> : null}
              {written?.state === "writing" ? <p>{text.chosen.writing}</p> : null}
              {firstLesson && (!written || written.state === "failed") ? <p>{written?.error ?? text.chosen.noLesson}</p> : null}
              {firstLesson && blocked ? <p>{todayMessages[language].oneAtATime}</p> : null}
              <div className={styles.actions}>
                {!course ? (
                  <Button variant="primary" onClick={() => onChoose(view, option)}>{text.chosen.resume}</Button>
                ) : routineReady ? (
                  <Button variant="primary" onClick={() => { location.hash = routeHref({ screen: "today" }); }}>{text.chosen.goToNow}</Button>
                ) : null}
                {course && !inFocus ? (
                  <Button variant="outline" aria-disabled={focus.isPending || undefined} onClick={() => { if (!focus.isPending) focus.mutate(courseId); }}>{text.chosen.makeFocus}</Button>
                ) : null}
                {firstLesson && lessonRef && (!written || written.state === "failed") ? (
                  <Button variant="outline" aria-disabled={blocked || undefined} onClick={() => { if (!blocked) void prepareLesson({ lessonRef, title: firstLesson.title, courseTitle: option.title }, queryClient); }}>{text.chosen.writeLesson}</Button>
                ) : null}
              </div>
            </>
          )}
          {close.error ? <p role="alert" className={styles.failure}>{close.error}</p> : null}
        </div>
      )}
      <DirectionOptionView option={option} strength={view.strengths[option.id]} folded={week !== null} />
      {/* Quem decidiu trocar escolhe antes de combinar a semana. */}
      {undecided === "switch" ? null : week}
      <details className={styles.details} open={undecided === "switch"}>
        <summary>{text.chosen.others}</summary>
        <DirectionList view={view} except={option.id} switching onChoose={(other) => onChoose(view, other)} />
      </details>
      {undecided === "switch" ? week : null}
    </>
  );
}

/** Da dúvida à direção em teste. Aparece uma coisa por vez: pergunta, conferência, espera ou resultado. */
export function DirectionSection({ data, today, routineReady, week }: { data: DirectionsResponse; today: string; routineReady: boolean; week: ReactNode }) {
  const language = useLanguage();
  const text = directionMessages[language];
  const { form, run, interrupted, queryClient } = useDirectionRun();
  const { latest, current } = data;
  // O que vai junto na revisão: o rumo escolhido ou, sem escolha, o mais novo.
  const reviewed = current ?? latest;
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const phase = run?.state === "running" ? run.kind : run?.kind === "research" ? "failed" : form ? `form-${form.step}` : `${current?.name}/${latest?.name}/${current?.chosen?.closed?.outcome}`;
  const shown = useRef(phase);
  useEffect(() => {
    if (shown.current === phase) return;
    shown.current = phase;
    // O botão usado saiu da tela e nada novo pegou o foco.
    if (document.activeElement === document.body) heading.current?.focus();
  }, [phase]);

  const choose = (view: DirectionView, option: DirectionOption) => void startChoice({ name: view.name, directionId: option.id, title: option.title }, queryClient);

  let content: ReactNode;
  if (run?.state === "running") {
    content = (
      <div className={styles.actions}>
        <Button variant="outline" onClick={() => void cancelDirectionRun(queryClient)}>{text.research.cancel}</Button>
      </div>
    );
  } else if (run?.kind === "research") {
    content = (
      <>
        <div role="alert" className={styles.status}>
          <p className={styles.failure}>{text.research.failed} {run.error ?? text.research.connectionLost}</p>
          <p>{text.research.nothingSaved}</p>
        </div>
        <div className={styles.actions}>
          <Button variant="primary" onClick={() => void startResearch(run.brief, run.review, queryClient)}>{text.research.retry}</Button>
          <Button
            onClick={() => {
              void dismissDirectionFailure(queryClient);
              // Depois de recarregar, as respostas vêm do pedido que o servidor guardou.
              if (!form) openForm(consentStep, run.review !== null, run.brief, null);
            }}
          >
            {text.research.edit}
          </Button>
        </div>
      </>
    );
  } else if (form) {
    content = form.step < consentStep ? (
      <>
        {latest ? null : <p className={styles.body}>{text.direction.intro}</p>}
        <BriefQuestion key={form.step} step={form.step} draft={form.draft} profile={data.profile} />
      </>
    ) : (
      <BriefConsent interrupted={interrupted} draft={form.draft} previous={form.review ? reviewed : null} onConfirm={(brief) => void startResearch(brief, form.review && reviewed ? { name: reviewed.name, revision: reviewed.revision } : null, queryClient)} />
    );
  } else if (!latest || !reviewed) {
    content = (
      <>
        <p className={styles.body}>{text.direction.intro}</p>
        <div className={styles.actions}>
          <Button variant="primary" onClick={() => openForm(0, false, null, data.weeklyMinutes)}>{text.direction.discover}</Button>
        </div>
      </>
    );
  } else {
    const newer = current && latest.name !== current.name ? latest : null;
    content = (
      <>
        {newer?.previous ? <DirectionChanges view={newer} /> : null}
        {newer ? (
          <details className={styles.details} open={!newer.previous || changesPlan(newer)}>
            <summary>{text.changes.full(fullDate(newer.date, language))}</summary>
            <DirectionList view={newer} switching onChoose={(option) => choose(newer, option)} />
          </details>
        ) : null}
        {current ? (
          <ChosenDirection view={current} today={today} routineReady={routineReady} week={week} onChoose={choose} />
        ) : (
          <>
            {latest.previous ? <DirectionChanges view={latest} /> : null}
            <DirectionList view={latest} switching={false} onChoose={(option) => choose(latest, option)} />
          </>
        )}
        <div className={styles.foot}>
          <span className={styles.hint}>{text.direction.researched(fullDate(reviewed.date, language))}</span>
          <Button variant="outline" onClick={() => openForm(consentStep, true, reviewed.brief, null)}>{text.direction.whatChanged}</Button>
          <Button onClick={() => openForm(0, false, reviewed.brief, null)}>{text.direction.answerAgain}</Button>
        </div>
      </>
    );
  }

  return (
    <section aria-labelledby={id} className={styles.section}>
      <header className={styles.head}>
        <h2 id={id} ref={heading} tabIndex={-1}>{text.direction.title}</h2>
      </header>
      {/* Sempre na tela: o leitor de tela só anuncia o que muda numa região que já existia. */}
      <div role="status" className={styles.status}>
        {run?.state !== "running" ? null : run.kind === "research" ? (
          <><p>{text.research.running}</p><p className={styles.hint}>{text.research.stay}</p></>
        ) : (
          <><p>{text.choice.running(run.title)}</p><p className={styles.hint}>{text.choice.stay}</p></>
        )}
      </div>
      {run?.kind === "choose" && run.state === "failed" ? (
        <p role="alert" className={styles.failure}>{run.error ?? text.research.connectionLost} {text.choice.failed}</p>
      ) : null}
      {content}
    </section>
  );
}
