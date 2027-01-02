import { useEffect, useReducer, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { TodayDirectionLine } from "../direction/TodayDirectionLine.tsx";
import { TrialClosing } from "../direction/TrialClosing.tsx";
import { useDirectionRun } from "../direction/useDirections.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { settleRevisit } from "../lesson/revisit.ts";
import { UngradedAnswers } from "../review/UngradedAnswers.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { ChooseDirection } from "./ChooseDirection.tsx";
import { formatLongDate, nextReviewText } from "./format.ts";
import { todayMessages } from "./messages.ts";
import { FreeDay, NowStep, PreparationLine, SkipRevisit, usePreparation } from "./NowStep.tsx";
import { shortWorkStep } from "./next-step.ts";
import { sameLesson } from "./preparation.ts";
import { StepPhrase } from "./StepPhrase.tsx";
import styles from "./TodayScreen.module.css";
import { useShortStep, useToday } from "./useToday.ts";
import { WeekClosing } from "./WeekClosing.tsx";

/** A tela Agora: o que fazer, por quê e um botão. Embaixo, o que vem depois e o estudo em foco. */
export function TodayScreen() {
  const language = useLanguage();
  const text = todayMessages[language];
  const { today } = useToday();
  const overview = useOverview();
  const preparation = usePreparation();
  const heading = useRef<HTMLHeadingElement>(null);

  const data = today.data;
  const planned = data?.nextStep;
  const now = planned && settleRevisit(planned.now);
  // Quem pula a releitura de uma aula ainda não escrita continua aqui: a tela relê a marca deste navegador.
  const [, rereadMark] = useReducer((count: number) => count + 1, 0);
  const courses = overview.data?.courses ?? [];
  const choosing = now?.kind === "choose_direction";
  // A direção já foi escolhida e o estudo está sendo criado: a linha do Rumo diz isso, e não há outra escolha a pedir.
  const { run } = useDirectionRun();
  const creating = choosing && run?.kind === "choose" && run.state === "running";
  const focus = data?.andamento.course ?? null;
  const ownPreparation = preparation !== null && now !== undefined && "lessonRef" in now && sameLesson(preparation.lessonRef, now.lessonRef);
  const freeDay = data?.studyDay?.free === true;
  // Fechar o teste leva segundos e cabe em dia livre. Com a aula sendo escrita, a tela acompanha a escrita, seja que dia for.
  const closingTrial = now?.kind === "close_trial";
  const resting = freeDay && !choosing && !closingTrial && !ownPreparation;
  const pendingCards = data?.session?.items.some((item) => item.kind === "review" && item.status === "pending") ?? false;
  // Reler não tem tempo estimado; o passo curto só muda algo se houver cartões para adiantar.
  const long = now?.kind === "revisit_lesson" ? pendingCards : (now?.minutes ?? 0) > 10;
  const canShorten = long && !choosing && !freeDay && !ownPreparation && now?.kind !== "prepare_lesson";
  const [hurried, setHurried] = useState(false);
  const shortStep = useShortStep(now !== undefined && (resting || (hurried && canShorten)));
  const short = shortWorkStep(shortStep.data && settleRevisit(shortStep.data));
  const shortened = hurried && canShorten ? short : null;
  // Em dia livre ou com pouco tempo, mostrar o que viria depois seria cobrar mais.
  // Pulada a releitura, a aula nova subiu para agora; repeti-la embaixo confundiria.
  const then = resting || (freeDay && closingTrial) || shortened || !planned?.then || now !== planned.now ? null : settleRevisit(planned.then);
  const offer = shortStep.isPending || !now || now.kind === "choose_direction" || now.kind === "close_trial" ? null : (short ?? now);
  const closing = data?.weekClosing ?? null;
  const pending = data?.session?.items.some((item) => item.status === "pending") ?? false;
  const reviewing = now?.kind === "review" || now?.kind === "continue_review";
  const nextReview = !pending && !reviewing && data?.nextReview ? nextReviewText(data.nextReview, new Date(), language) : null;
  // Os estudos a escolher vêm da outra consulta; até ela chegar, nada de dizer que não há nenhum.
  const loading = today.isPending || (choosing && overview.isPending);

  // O botão usado some quando o passo muda. Se o foco caiu no corpo da página, ele vai para o título do passo novo.
  const view = now && !loading ? `${now.kind} ${ownPreparation ? preparation.state : ""} ${closing?.week ?? ""}` : null;
  const lastView = useRef<string | null>(null);
  useEffect(() => {
    if (view && lastView.current && view !== lastView.current && (!document.activeElement || document.activeElement === document.body)) {
      heading.current?.focus();
    }
    lastView.current = view;
  }, [view]);

  // O passo trocou a pedido: quem usa leitor de tela ouve o novo.
  const isShortened = shortened !== null;
  const wasShortened = useRef(false);
  useEffect(() => {
    if (isShortened !== wasShortened.current) heading.current?.focus();
    wasShortened.current = isShortened;
  }, [isShortened]);

  function toggleShort() {
    setHurried(!isShortened);
    if (shortStep.isError) void shortStep.refetch();
  }

  return (
    <div className={styles.frame}>
      <TopBar title={text.title}>{formatLongDate(new Date(), language)}</TopBar>
      <div className={styles.body}>
        {loading ? <p role="status" className={styles.secondary}>{text.loading}</p> : null}
        {choosing && overview.isError ? <ErrorState message={text.studiesError} onRetry={() => void overview.refetch()} /> : null}
        {today.isError ? <ErrorState message={text.loadError} onRetry={() => void today.refetch()} /> : null}
        {loading ? null : <TodayDirectionLine onDismiss={() => heading.current?.focus()} />}
        {now && !loading && !creating ? (
          now.kind === "choose_direction" ? (
            <ChooseDirection
              finished={now.reason.code === "course_finished" && focus ? { id: focus.id, title: focus.title, total: now.reason.total } : null}
              courses={courses}
              headingRef={heading}
              freeDay={freeDay}
            />
          ) : now.kind === "close_trial" ? (
            <TrialClosing closing={now.trial} headingRef={heading} />
          ) : resting ? (
            <FreeDay step={offer} courses={courses} headingRef={heading} secondary={offer?.kind === "revisit_lesson" ? <SkipRevisit step={offer} onSkip={rereadMark} /> : null} />
          ) : (
            <NowStep
              step={shortened ?? now}
              courses={courses}
              headingRef={heading}
              short={isShortened}
              finished={focus && "lessonRef" in now && now.lessonRef.courseId !== focus.id ? focus.title : null}
              secondary={
                <>
                  {!isShortened && now.kind === "revisit_lesson" ? <SkipRevisit step={now} onSkip={rereadMark} /> : null}
                  {canShorten ? <Button onClick={toggleShort}>{isShortened ? text.fullStep : text.shortOnTime}</Button> : null}
                </>
              }
            />
          )
        ) : null}
        {hurried && canShorten && shortStep.isError ? <p role="alert" className={styles.failure}>{text.shortError}</p> : null}
        {data && !loading ? (
          <>
            {closing ? <WeekClosing key={closing.week} closing={closing} /> : null}
            {ownPreparation || creating ? null : <PreparationLine />}
            {data.ungraded ? <UngradedAnswers count={data.ungraded} /> : null}
            {then || focus ? (
              <dl className={styles.facts}>
                {then ? (
                  <>
                    <dt>{text.then}</dt>
                    <dd>
                      <StepPhrase step={then} courses={courses} />
                      {then.minutes !== null ? <span className={styles.count}> · {then.minutes} min</span> : null}
                    </dd>
                  </>
                ) : null}
                {focus ? (
                  <>
                    <dt>{text.focus}</dt>
                    <dd>
                      <a href={routeHref({ screen: "study", courseId: focus.id })} lang={contentLang(focus.title)}>{focus.title}</a>
                      <span className={styles.count}> · {text.focusProgress(focus.done, focus.total)}</span>
                    </dd>
                  </>
                ) : null}
              </dl>
            ) : null}
            {nextReview ? <p className={styles.secondary}>{nextReview}</p> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
