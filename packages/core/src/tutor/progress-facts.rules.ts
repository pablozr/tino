import type { CourseSummary } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import type { Plan } from "../profile/profile.types.ts";
import type { StudyHistory } from "../progress/history.types.ts";
import { courseIdleDays, courseProgress, longestGap, planWeek, sessionDays, studiedDates } from "../progress/progress.rules.ts";
import type { Progress } from "../progress/progress.types.ts";
import { daysBetween, lastNDates, toLocalDate } from "../shared/date.rules.ts";
import type { ProgressFacts } from "./tutor.types.ts";

const DEFAULT_DAILY_MINUTES = 25;
const WINDOW = 14;

/** Números prontos para o orientador falar de progresso sem calcular nada. "Sessão" é um dia com estudo, como `studiedDates` define. */
export function buildProgressFacts(input: {
  today: string;
  plan: Plan | null;
  courses: CourseSummary[];
  /** Ids dos estudos arquivados: as aulas deles saem das contagens e vão à parte. */
  archived?: ReadonlySet<string>;
  progress: Progress;
  history: StudyHistory;
  assessments: { answeredAt: string }[];
  stepAnswers: StepAnswersFile;
}): ProgressFacts {
  const { today, plan, courses, archived = new Set<string>(), progress, history, assessments, stepAnswers } = input;
  const window = new Set(lastNDates(today, WINDOW));
  const studied = studiedDates({ sessions: history.sessions, assessments, progress, stepAnswers });
  const days = sessionDays(studied.map((date) => ({ date, itemsDone: 1 })), today, WINDOW);
  const lastStudied = studied.reduce<string | null>((latest, date) => (latest === null || date > latest ? date : latest), null);

  const completed = Object.entries(progress.lessons).map(([key, { completedAt }]) => ({ key, completedAt }));
  const last = completed.reduce<(typeof completed)[number] | null>((latest, c) => (latest === null || c.completedAt > latest.completedAt ? c : latest), null);
  // Como a tela conta: só aula escrita que segue no roteiro.
  const written = (list: CourseSummary[]) => new Set(list.flatMap((c) => c.lessons.map((l) => lessonRefKey({ courseId: c.id, lessonId: l.id }))));
  const active = written(courses.filter((c) => !archived.has(c.id)));
  const counted = completed.filter((c) => active.has(c.key));
  const shelved = written(courses.filter((c) => archived.has(c.id)));
  let lastCompleted: ProgressFacts["lastCompleted"] = null;
  if (last) {
    const [courseId = "", lessonId = ""] = last.key.split("/");
    const ref: LessonRef = { courseId, lessonId };
    const title = courses.find((c) => c.id === courseId)?.lessons.find((l) => l.id === lessonId)?.title ?? lessonId;
    lastCompleted = { ref, title, completedAt: last.completedAt };
  }

  const current = courses.find((c) => c.id === plan?.currentCourse);
  return {
    today,
    hasData: completed.length > 0 || history.sessions.length > 0 || studied.length > 0,
    daysSinceLastSession: lastStudied === null ? null : daysBetween(lastStudied, today),
    sessionsLast14: days.filter(Boolean).length,
    longestGapLast14: longestGap(days),
    activeDaysTotal: studied.length,
    minutesDoneLast14: history.sessions.filter((s) => window.has(s.date)).reduce((sum, s) => sum + s.minutesDone, 0),
    lessonsCompletedTotal: counted.length,
    lessonsCompletedArchived: completed.filter((c) => shelved.has(c.key)).length,
    lessonsCompletedLast14: counted.filter((c) => window.has(toLocalDate(new Date(c.completedAt)))).length,
    currentCourse: current
      ? { id: current.id, title: current.title, ...courseProgress(current, progress), idleDays: courseIdleDays(current.id, progress, today) }
      : null,
    planWeek: plan ? planWeek(plan, today) : null,
    dailyMinutes: plan?.dailyMinutes ?? DEFAULT_DAILY_MINUTES,
    lastCompleted,
  };
}
