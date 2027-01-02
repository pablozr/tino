import type { OverviewCourse } from "@tino/core";
import { type ReactNode, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { boardMessages } from "../board/messages.ts";
import { SavedCard } from "../board/SavedCard.tsx";
import { useBoard } from "../board/useBoard.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { revisitSettled } from "../lesson/revisit.ts";
import { useToday } from "../today/useToday.ts";
import { CalibrationBlock } from "../trail/CalibrationBlock.tsx";
import { MapNotice } from "../trail/MapNotice.tsx";
import { MistakesBlock } from "../trail/MistakesBlock.tsx";
import { trailMessages } from "../trail/messages.ts";
import { RecallBlock } from "../trail/RecallBlock.tsx";
import { TrailPath } from "../trail/TrailPath.tsx";
import { UnitDetail } from "../trail/UnitDetail.tsx";
import { useCalibration } from "../trail/useCalibration.ts";
import { useEvidence } from "../trail/useEvidence.ts";
import { useMistakes } from "../trail/useMistakes.ts";
import { useTrail } from "../trail/useTrail.ts";
import { WeakBase } from "../trail/WeakBase.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { Icon } from "../ui/Icon.tsx";
import { studyMessages } from "./messages.ts";
import styles from "./StudyPath.module.css";

type StudyPathProps = { course: OverviewCourse; courseText: string[]; onRequest: (message: string) => void; onWrite: () => void };

/** O centro do Estudo: o caminho das aulas e, recolhido embaixo, o que ajuda a olhar para trás. */
export function StudyPath({ course, courseText, onRequest, onWrite }: StudyPathProps) {
  const text = studyMessages[useLanguage()];
  return (
    <div className={styles.content}>
      {course.lessons.length + course.planned.length > 0 ? (
        <Lessons course={course} courseText={courseText} onRequest={onRequest} />
      ) : (
        <div className={styles.empty}>
          <p>{text.emptyPlan}</p>
          <Button variant="outline" onClick={onWrite}>{text.writeRequest}</Button>
        </div>
      )}
      <More course={course} />
    </div>
  );
}

function Lessons({ course, courseText, onRequest }: Omit<StudyPathProps, "onWrite">) {
  const language = useLanguage();
  const text = trailMessages[language];
  const trail = useTrail(course.id);
  const evidence = useEvidence(course.id).data;
  const { today } = useToday();
  // Sem escolha, abre a aula que pede atenção; `null` é a pessoa ter fechado a aula aberta.
  const [chosen, setChosen] = useState<string | null>();
  const data = trail.data;

  if (!data) {
    return trail.isError ? (
      <>
        <ErrorState message={text.loadError} onRetry={() => void trail.refetch()} todayHref={routeHref({ screen: "today" })} />
        <LessonList course={course} courseText={courseText} />
      </>
    ) : (
      <p role="status" className={styles.note}>{text.loading}</p>
    );
  }

  const proofOf = (lessonId: string) => evidence?.lessons.find((lesson) => lesson.lessonId === lessonId);
  // A prova e o aviso da base seguem a mesma próxima aula do Hoje; sem ela, vale a da trilha.
  const nextId = evidence ? evidence.nextLesson?.lessonId : data.next?.lessonId;
  const next = data.units.find((unit) => unit.lessonId === nextId);
  // O Agora propõe esta mesma base antes da aula nova, e a releitura a resolve nos dois; aí vale a base seguinte.
  const base =
    next && evidence?.weakBase
      ? [evidence.weakBase, ...evidence.otherBases].find(
          ({ action, lessonId, wrongAt }) =>
            action !== "read" || wrongAt === null || !revisitSettled({ courseId: course.id, lessonId }, wrongAt, { courseId: course.id, lessonId: next.lessonId }),
        )
      : undefined;
  const step = data.units.find((unit) => unit.lessonId === base?.lessonId) ?? next;
  const focus = step ?? data.units.find((unit) => ["wrong_last", "review_due"].includes(proofOf(unit.lessonId)?.state ?? "")) ?? data.units[0];
  const unit = chosen === undefined ? focus : data.units.find((item) => item.lessonId === chosen);
  // Só dá para revisar o que está na sessão de hoje.
  const reviewToday = (lessonId: string) =>
    (today.data?.session?.items ?? []).some(
      (item) => item.kind === "review" && item.lessonRef.courseId === course.id && item.lessonRef.lessonId === lessonId && item.cards.some((card) => card.status === "pending"),
    );
  const baseLinked = base !== undefined && unit?.lessonId === base.lessonId && (base.action === "read" || reviewToday(base.lessonId));
  return (
    <>
      {data.mapped === "full" ? null : <MapNotice key={course.id} courseId={course.id} mapped={data.mapped} server={data.build} />}
      <TrailPath
        trail={data}
        evidence={evidence}
        nextId={next?.lessonId}
        stepId={step?.lessonId}
        completed={course.completed}
        courseText={courseText}
        open={unit?.lessonId}
        onToggle={(lessonId) => setChosen(lessonId === unit?.lessonId ? null : lessonId)}
        beforeNext={base && next ? <WeakBase courseId={course.id} base={base} nextTitle={next.title} courseText={courseText} linked={baseLinked} /> : null}
        detail={
          unit ? (
            <UnitDetail
              trail={data}
              unit={unit}
              evidence={proofOf(unit.lessonId)}
              completed={course.completed.includes(unit.lessonId)}
              next={unit === next}
              courseText={courseText}
              reviewToday={reviewToday(unit.lessonId)}
              onRequest={() => onRequest(boardMessages[language].draft(unit.title, data.title))}
            />
          ) : null
        }
      />
    </>
  );
}

/** Sem a trilha, as aulas que a visão geral já conhece: escritas com link, planejadas marcadas. */
function LessonList({ course, courseText }: { course: OverviewCourse; courseText: string[] }) {
  const text = studyMessages[useLanguage()];
  return (
    <ul aria-label={text.lessons} className={styles.lessons}>
      {course.lessons.map((lesson) => (
        <li key={lesson.id}>
          <a href={routeHref({ screen: "lesson", courseId: course.id, lessonId: lesson.id })} lang={contentLang(lesson.title, ...courseText)}>
            <Icon name={course.completed.includes(lesson.id) ? "check" : "circle"} />
            {lesson.title}
          </a>
        </li>
      ))}
      {course.planned.map((item) => (
        <li key={item.id}>
          <Icon name="circleDashed" />
          <span lang={contentLang(item.title, ...courseText)}>{item.title}</span>
          <span className={styles.note}>{text.planned}</span>
        </li>
      ))}
    </ul>
  );
}

function More({ course }: { course: OverviewCourse }) {
  const language = useLanguage();
  const units = useTrail(course.id).data?.units ?? [];
  const mistakes = useMistakes(course.id).data?.mistakes ?? [];
  const calibration = useCalibration(course.id).data;
  const graded = calibration !== undefined && (calibration.delayedRecall.graded > 0 || calibration.levels.some((level) => level.graded > 0));
  const saved = useBoard().data?.lanes.find((lane) => lane.courseId === course.id)?.columns.saved ?? [];
  return (
    <>
      {mistakes.length > 0 || graded ? (
        <Fold title={studyMessages[language].insights}>
          <MistakesBlock courseId={course.id} mistakes={mistakes} lessons={[...course.lessons, ...course.planned]} />
          {calibration ? <RecallBlock recall={calibration.delayedRecall} /> : null}
          {calibration ? <CalibrationBlock calibration={calibration} units={units} /> : null}
        </Fold>
      ) : null}
      {saved.length > 0 ? (
        <Fold title={boardMessages[language].savedCount(saved.length)}>
          <ul className={styles.saved}>
            {saved.map((card) => (
              <li key={card.id}><SavedCard card={card} /></li>
            ))}
          </ul>
        </Fold>
      ) : null}
    </>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.fold}>
      <summary>
        <Icon name="chevron" />
        <h2>{title}</h2>
      </summary>
      <div className={styles.foldBody}>{children}</div>
    </details>
  );
}
