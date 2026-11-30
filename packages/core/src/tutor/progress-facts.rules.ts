import type { CourseSummary } from "../course/course.types.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { Plan } from "../profile/profile.types.ts";
import type { StudyHistory } from "../progress/history.types.ts";
import { courseIdleDays, courseProgress, planWeek, sessionDays } from "../progress/progress.rules.ts";
import type { Progress } from "../progress/progress.types.ts";
import { daysBetween, lastNDates, toLocalDate } from "../shared/date.rules.ts";
import type { ProgressFacts } from "./tutor.types.ts";

const DEFAULT_DAILY_MINUTES = 25;
const WINDOW = 14;

function longestGap(days: boolean[]): number {
  let longest = 0;
  let run = 0;
  for (const studied of days) {
    run = studied ? 0 : run + 1;
    longest = Math.max(longest, run);
  }
  return longest;
}

/** Números prontos para o orientador falar de progresso sem calcular nada. "Sessão" é um dia com item concluído. */
export function buildProgressFacts(input: {
  today: string;
  plan: Plan | null;
  courses: CourseSummary[];
  progress: Progress;
  history: StudyHistory;
}): ProgressFacts {
  const { today, plan, courses, progress, history } = input;
  const window = new Set(lastNDates(today, WINDOW));
  const days = sessionDays(history.sessions, today, WINDOW);
  const studiedDates = history.sessions.filter((s) => s.itemsDone > 0).map((s) => s.date);
  const lastStudied = studiedDates.reduce<string | null>((latest, date) => (latest === null || date > latest ? date : latest), null);

  const completed = Object.entries(progress.lessons).map(([key, { completedAt }]) => ({ key, completedAt }));
  const last = completed.reduce<(typeof completed)[number] | null>((latest, c) => (latest === null || c.completedAt > latest.completedAt ? c : latest), null);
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
    hasData: completed.length > 0 || history.sessions.length > 0,
    daysSinceLastSession: lastStudied === null ? null : daysBetween(lastStudied, today),
    sessionsLast14: days.filter(Boolean).length,
    longestGapLast14: longestGap(days),
    activeDaysTotal: studiedDates.length,
    minutesDoneLast14: history.sessions.filter((s) => window.has(s.date)).reduce((sum, s) => sum + s.minutesDone, 0),
    lessonsCompletedTotal: completed.length,
    lessonsCompletedLast14: completed.filter((c) => window.has(toLocalDate(new Date(c.completedAt)))).length,
    currentCourse: current
      ? { id: current.id, title: current.title, ...courseProgress(current, progress), idleDays: courseIdleDays(current.id, progress, today) }
      : null,
    planWeek: plan ? planWeek(plan, today) : null,
    dailyMinutes: plan?.dailyMinutes ?? DEFAULT_DAILY_MINUTES,
    lastCompleted,
  };
}
