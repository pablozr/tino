import { routeHref } from "../app/routes.ts";
import { ScreenHeading } from "../layout/ScreenHeading.tsx";
import { TopBar } from "../layout/TopBar.tsx";
import { useToday } from "../today/useToday.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { Icon } from "../ui/Icon.tsx";
import { CheckBlock } from "./CheckBlock.tsx";
import { ExampleCallout } from "./ExampleCallout.tsx";
import { Exercise } from "./Exercise.tsx";
import { LessonAside, LessonOutlineLine } from "./LessonAside.tsx";
import { LessonBody } from "./LessonBody.tsx";
import styles from "./LessonScreen.module.css";
import { lessonOutline } from "./outline.ts";
import { nextPendingHref, stepHref, stepIndex } from "./steps.ts";
import { useCompleteLesson } from "./useCompleteLesson.ts";
import { useLesson } from "./useLesson.ts";

export function LessonScreen({ courseId, lessonId, fromToday }: { courseId: string; lessonId: string; fromToday: boolean }) {
  const lessonQuery = useLesson(courseId, lessonId);
  const { today } = useToday();
  const complete = useCompleteLesson();

  const items = fromToday ? (today.data?.session?.items ?? []) : [];
  const ref = { courseId, lessonId };
  const step = stepIndex(items, ref);
  const previous = step > 0 ? items[step - 1] : undefined;
  const next = step >= 0 ? items[step + 1] : undefined;
  const data = lessonQuery.data;

  if (!data) {
    return (
      <>
        <TopBar title="Aula" />
        {lessonQuery.isError ? (
          <ErrorState
            className={styles.message}
            message="Não foi possível abrir esta aula."
            onRetry={() => void lessonQuery.refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <p className={styles.message}>Abrindo a aula…</p>
        )}
      </>
    );
  }

  const { lesson } = data;
  // Com a pergunta sobre o raciocínio em aberto, concluir só depois de responder ou pular (mesma regra do Exercise)
  const followUp = data.exerciseResult?.assessment.followUp;
  const questionOpen = data.exerciseResult?.assessment.status === "corrigida" && followUp?.reply === undefined && followUp?.skipped !== true && (followUp?.question ?? null) !== null;
  const revealed = data.exerciseResult !== null && !questionOpen;
  const outline = lessonOutline(lesson.explanation, lesson.exercise.kind, lesson.check !== undefined);

  return (
    <>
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
            <span className={styles.stepCount}>
              Passo {step + 1} de {items.length}
            </span>
            <div
              role="progressbar"
              aria-label="Progresso da sessão"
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
              <Button aria-label="Passo anterior" disabled={!previous} onClick={() => previous && (location.hash = stepHref(previous))}>
                <Icon name="back" />
              </Button>
              <Button aria-label="Próximo passo" disabled={!next} onClick={() => next && (location.hash = stepHref(next))}>
                <Icon name="forward" />
              </Button>
            </div>
          </div>
        ) : null}
      </header>
      <div className={styles.body}>
        <article className={styles.article}>
          <div className={styles.content}>
            <LessonOutlineLine outline={outline} courseId={courseId} lessonId={lessonId} />
            <header className={styles.heading}>
              <ScreenHeading title={lesson.title} className={styles.title} />
              <p className={styles.objective}>{lesson.objective}</p>
            </header>
            <LessonBody explanation={lesson.explanation} outline={outline} />
            <ExampleCallout example={lesson.example} />
            <Exercise courseId={courseId} lessonId={lessonId} exercise={lesson.exercise} result={data.exerciseResult} />
            {lesson.check ? <CheckBlock check={lesson.check} /> : null}
            {revealed ? (
              <div className={styles.finish}>
                <Button
                  variant="primary"
                  disabled={complete.isPending}
                  onClick={() =>
                    complete.mutate(ref, {
                      onSuccess: () => {
                        location.hash = fromToday ? nextPendingHref(items, ref) : routeHref({ screen: "today" });
                      },
                    })
                  }
                >
                  Concluir aula
                </Button>
                {complete.isError ? <span className={styles.error}>Não foi possível concluir. Tente de novo.</span> : null}
              </div>
            ) : null}
          </div>
        </article>
        <LessonAside outline={outline} fileName={data.fileName} filePath={data.filePath} courseId={courseId} lessonId={lessonId} />
      </div>
    </>
  );
}
