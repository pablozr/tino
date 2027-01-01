import { useEffect, useRef } from "react";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { UngradedAnswers } from "../review/UngradedAnswers.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { ChooseDirection } from "./ChooseDirection.tsx";
import { formatLongDate, nextReviewText } from "./format.ts";
import { todayMessages } from "./messages.ts";
import { NowStep, PreparationLine, usePreparation } from "./NowStep.tsx";
import { sameLesson } from "./preparation.ts";
import { SessionDetails } from "./SessionDetails.tsx";
import { StepPhrase } from "./StepPhrase.tsx";
import styles from "./TodayScreen.module.css";
import { useToday } from "./useToday.ts";

/** A tela Agora: o que fazer, por quê e um botão. O resto do dia fica recolhido embaixo. */
export function TodayScreen() {
  const language = useLanguage();
  const text = todayMessages[language];
  const { today, setStatus } = useToday();
  const overview = useOverview();
  const preparation = usePreparation();
  const heading = useRef<HTMLHeadingElement>(null);

  const data = today.data;
  const session = data?.session?.items.length ? data.session : null;
  const now = data?.nextStep?.now;
  const then = data?.nextStep?.then;
  const courses = overview.data?.courses ?? [];
  const choosing = now?.kind === "choose_direction";
  // Sem foco, `andamento.course` ainda pode trazer o estudo arquivado que estava nele.
  const focus = choosing && now.reason.code === "no_focus" ? null : (data?.andamento.course ?? null);
  const ownPreparation = preparation !== null && now !== undefined && "lessonRef" in now && sameLesson(preparation.lessonRef, now.lessonRef);
  const pending = session?.items.some((item) => item.status === "pending") ?? false;
  const nextReview = !pending && data?.nextReview ? nextReviewText(data.nextReview, new Date(), language) : null;
  // Os estudos a escolher vêm da outra consulta; até ela chegar, nada de dizer que não há nenhum.
  const loading = today.isPending || (choosing && overview.isPending);

  // O botão usado some quando o passo muda. Se o foco caiu no corpo da página, ele vai para o título do passo novo.
  const view = now && !loading ? `${now.kind} ${ownPreparation ? preparation.state : ""}` : null;
  const lastView = useRef<string | null>(null);
  useEffect(() => {
    if (view && lastView.current && view !== lastView.current && (!document.activeElement || document.activeElement === document.body)) {
      heading.current?.focus();
    }
    lastView.current = view;
  }, [view]);

  return (
    <div className={styles.frame}>
      <TopBar title={text.title}>{formatLongDate(new Date(), language)}</TopBar>
      <div className={styles.body}>
        {loading ? <p role="status" className={styles.secondary}>{text.loading}</p> : null}
        {choosing && overview.isError ? <ErrorState message={text.studiesError} onRetry={() => void overview.refetch()} /> : null}
        {today.isError ? <ErrorState message={text.loadError} onRetry={() => void today.refetch()} /> : null}
        {now && !loading ? (
          now.kind === "choose_direction" ? (
            <ChooseDirection
              finished={now.reason.code === "course_finished" && focus ? { id: focus.id, title: focus.title, total: now.reason.total } : null}
              courses={courses}
              headingRef={heading}
            />
          ) : (
            <NowStep step={now} courses={courses} headingRef={heading} />
          )
        ) : null}
        {data && !loading ? (
          <>
            {ownPreparation ? null : <PreparationLine />}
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
            {session ? <SessionDetails session={session} startOpen={!now} onRecallDone={(id) => setStatus.mutate({ id, status: "done" })} /> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
