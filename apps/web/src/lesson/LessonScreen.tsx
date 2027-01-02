import { isFragile } from "@tino/core/lesson/step-answers.schema.ts";
import { REVIEW_SCORE } from "@tino/core/review/review.schema.ts";
import { type CSSProperties, useEffect, useRef } from "react";
import { ApiError, serverReason } from "../api/client.ts";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { ScreenHeading } from "../layout/ScreenHeading.tsx";
import { TopBar } from "../layout/TopBar.tsx";
import { useToday } from "../today/useToday.ts";
import { chatDraftKey, draftWith, keepDraft } from "../tutor/draftStore.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { Icon } from "../ui/Icon.tsx";
import { scrollToAnchor } from "../ui/motion.ts";
import { CheckBlock } from "./CheckBlock.tsx";
import { ExampleCallout } from "./ExampleCallout.tsx";
import { Exercise } from "./Exercise.tsx";
import { LessonAside, LessonOutlineLine } from "./LessonAside.tsx";
import { LessonBody } from "./LessonBody.tsx";
import styles from "./LessonScreen.module.css";
import { LessonSources } from "./LessonSources.tsx";
import { FragileSteps, LessonSteps } from "./LessonSteps.tsx";
import { lessonMessages } from "./messages.ts";
import { lessonOutline, stepAnchor } from "./outline.ts";
import { markRevisited } from "./revisit.ts";
import { openSteps, releaseAll, stepsDone } from "./step-progress.ts";
import { nextPendingHref, stepHref, stepIndex } from "./steps.ts";
import { useCompleteLesson } from "./useCompleteLesson.ts";
import { useLesson } from "./useLesson.ts";
import { useStepProgress } from "./useStepProgress.ts";

export function LessonScreen({ courseId, lessonId, fromToday }: { courseId: string; lessonId: string; fromToday: boolean }) {
  const t = useMessages(lessonMessages);
  const lessonQuery = useLesson(courseId, lessonId);
  const { today } = useToday();
  const complete = useCompleteLesson();
  const stepProgress = useStepProgress({ courseId, lessonId }, lessonQuery.data);

  const items = fromToday ? (today.data?.session?.items ?? []) : [];
  const ref = { courseId, lessonId };
  const step = stepIndex(items, ref);
  const previous = step > 0 ? items[step - 1] : undefined;
  const next = step >= 0 ? items[step + 1] : undefined;
  const data = lessonQuery.data;

  // Abrir uma aula já concluída é reler. Só a primeira resposta nova do servidor conta: concluir aqui dentro não é releitura.
  const opened = useRef<string | null>(null);
  const completedAt = lessonQuery.isFetching ? undefined : data?.completedAt;
  useEffect(() => {
    const key = `${courseId}/${lessonId}`;
    if (completedAt === undefined || opened.current === key) return;
    opened.current = key;
    if (completedAt !== null) markRevisited({ courseId, lessonId });
  }, [completedAt, courseId, lessonId]);

  if (!data) {
    const missing = lessonQuery.error instanceof ApiError && lessonQuery.error.status === 404;
    return (
      <>
        <TopBar title={t.topBar} />
        {lessonQuery.isError ? (
          <ErrorState
            className={styles.message}
            message={missing ? t.notFound : t.openError}
            onRetry={missing ? undefined : () => void lessonQuery.refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <p className={styles.message}>{t.opening}</p>
        )}
      </>
    );
  }

  const { lesson } = data;
  // Com a pergunta sobre o raciocínio em aberto, concluir só depois de responder ou pular (mesma regra do Exercise)
  const followUp = data.exerciseResult?.assessment.followUp;
  const questionOpen = data.exerciseResult?.assessment.status === "corrigida" && followUp?.reply === undefined && followUp?.skipped !== true && (followUp?.question ?? null) !== null;
  const revealed = data.exerciseResult !== null && !questionOpen;
  const steps = lesson.steps ?? [];
  const released = data.exerciseResult !== null || data.completedAt !== null;
  const current = stepProgress.progress;
  const progress = released ? releaseAll(steps, current) : current;
  const fragile = steps.filter((item) => isFragile(item, progress[item.id] ?? {}) && !data.settledSteps?.includes(item.id));
  const open = openSteps(steps, progress);
  const finished = stepsDone(steps, progress);
  const started = !released && Object.keys(current).length > 0;
  const resume = steps[open - 1];
  const outcome = data.exerciseResult?.assessment;
  const wrong = outcome?.status === "corrigida" && outcome.score !== null && outcome.score < REVIEW_SCORE.partial;
  const outline = lessonOutline(
    lesson.explanation,
    lesson.exercise.kind,
    lesson.check !== undefined,
    t,
    steps.map((item, index) => {
      return { id: item.id, title: item.title, state: index >= open ? "locked" : fragile.includes(item) ? "fragile" : progress[item.id]?.done ? "done" : "open" };
    }),
  );
  const readingRest = finished ? undefined : { "--reading-rest": `${100 - (100 * open) / (steps.length + 1)}%` };

  return (
    <div className={styles.screen} style={readingRest as CSSProperties | undefined}>
      <span className={styles.reading} aria-hidden="true" />
      <header className={styles.bar}>
        <div className={styles.crumbs}>
          <span className={styles.course}>{data.courseTitle}</span>
          <Icon name="forward" className={styles.separator} />
          <span className={styles.lessonTitle}>
            {lessonId.split("-")[0]} · {lesson.title}
          </span>
        </div>
        {step >= 0 ? (
          <div className={styles.steps}>
            {/* Aula em partes já conta as suas: o contador da sessão ao lado confunde. */}
            {steps.length === 0 ? <span className={styles.stepCount}>{t.step(step + 1, items.length)}</span> : null}
            <div
              role="progressbar"
              aria-label={t.sessionProgress}
              aria-valuemin={0}
              aria-valuemax={items.length}
              aria-valuenow={step}
              className={styles.segments}
            >
              {items.map((item, index) => (
                <span
                  key={item.id}
                  className={`${styles.segment} ${index < step ? styles.segmentDone : index === step ? styles.segmentCurrent : ""}`}
                />
              ))}
            </div>
            <div className={styles.nav}>
              <Button aria-label={t.previousStep} disabled={!previous} onClick={() => previous && (location.hash = stepHref(previous))}>
                <Icon name="back" />
              </Button>
              <Button aria-label={t.nextStep} disabled={!next} onClick={() => next && (location.hash = stepHref(next))}>
                <Icon name="forward" />
              </Button>
            </div>
          </div>
        ) : null}
      </header>
      <div className={`${styles.body} scroll-fade`}>
        <article className={styles.article}>
          <div className={styles.content}>
            <LessonOutlineLine outline={outline} courseId={courseId} lessonId={lessonId} />
            <header className={styles.heading}>
              <ScreenHeading title={lesson.title} className={styles.title} />
              <p className={styles.objective}>{lesson.objective}</p>
              {data.resumes ? (
                <p className={styles.resumes}>
                  {t.resumes(data.resumes.lessonId.split("-")[0]!)}
                  {data.resumes.label ? <>: <span lang={contentLang(data.resumes.label, data.courseTitle)}>{data.resumes.label}</span></> : "."}
                </p>
              ) : null}
              {/* A aula abre sempre no topo; quem parou no meio decide se vai direto. */}
              {started && resume && (finished || open > 1) ? (
                <Button variant="outline" className={styles.resume} onClick={() => scrollToAnchor(finished ? "exercicio" : stepAnchor(resume.id))}>
                  {finished ? t.goToExercise : t.goToPart(open)}
                </Button>
              ) : null}
            </header>
            <LessonBody explanation={lesson.explanation} outline={outline} />
            <LessonSteps courseId={courseId} lessonId={lessonId} steps={steps} fragile={fragile} orders={data.stepOrders} open={open} progress={progress} onMove={stepProgress.move} />
            {finished ? (
              <>
                <ExampleCallout example={lesson.example} />
                <FragileSteps fragile={fragile} answered={data.exerciseResult !== null} />
                <Exercise courseId={courseId} lessonId={lessonId} exercise={lesson.exercise} optionOrder={data.optionOrder} result={data.exerciseResult} />
                {lesson.check ? <CheckBlock courseId={courseId} lessonId={lessonId} check={lesson.check} /> : null}
                <LessonSources sources={lesson.sources} />
              </>
            ) : null}
            {revealed ? (
              <div className={styles.finish}>
                <Button
                  variant="primary"
                  aria-disabled={complete.isPending}
                  onClick={() => {
                    if (complete.isPending) return;
                    complete.mutate(ref, {
                      onSuccess: () => {
                        // Errado o exercício, a aula seguinte da sessão pode depender desta: quem decide é o Agora.
                        location.hash = fromToday && !wrong ? nextPendingHref(items, ref) : routeHref({ screen: "today" });
                      },
                    });
                  }}
                >
                  {t.completeLesson}
                </Button>
                {complete.isError ? <span role="alert" className={styles.error}>{serverReason(complete.error) ?? t.completeError}</span> : null}
              </div>
            ) : null}
            <p className={styles.byAi}>
              {t.writtenByAi}{" "}
              <a href={routeHref({ screen: "study", courseId, lesson: lessonId })} onClick={() => keepDraft(chatDraftKey(courseId), draftWith(chatDraftKey(courseId), t.errorDraft))}>
                {t.reportError}
              </a>
            </p>
          </div>
        </article>
        <LessonAside outline={outline} courseId={courseId} lessonId={lessonId} answered={data.exerciseResult !== null} />
      </div>
    </div>
  );
}
