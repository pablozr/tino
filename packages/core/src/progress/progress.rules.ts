import type { LanguageValue as Language } from "../api/language.schema.ts";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import { coreText } from "../messages.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { Plan } from "../profile/profile.types.ts";
import { daysBetween, lastNDates, toLocalDate } from "../shared/date.rules.ts";
import type { Progress } from "./progress.types.ts";

export function emptyProgress(): Progress {
  return { version: 1, lessons: {} };
}

export function markLessonDone(p: Progress, ref: LessonRef, at: string): Progress {
  const key = lessonRefKey(ref);
  if (p.lessons[key]) return p;
  return { ...p, lessons: { ...p.lessons, [key]: { completedAt: at } } };
}

/** Ids das aulas escritas do curso já concluídas, na ordem do outline. */
export function completedLessonIds(summary: CourseSummary, p: Progress): string[] {
  return summary.lessons.map((l) => l.id).filter((lessonId) => p.lessons[lessonRefKey({ courseId: summary.id, lessonId })] !== undefined);
}

export function courseProgress(summary: CourseSummary, p: Progress): { done: number; total: number } {
  return { done: completedLessonIds(summary, p).length, total: summary.total };
}

/** Uma entrada por dia, da mais antiga para hoje: verdadeiro se algum item ficou `done` naquele dia. */
export function sessionDays(days: { date: string; itemsDone: number }[], today: string, n = 14): boolean[] {
  const studied = new Set(days.filter((d) => d.itemsDone > 0).map((d) => d.date));
  return lastNDates(today, n).map((date) => studied.has(date));
}

type StudyRecords = { sessions: { date: string; itemsDone: number }[]; assessments: { answeredAt: string }[]; progress: Progress; stepAnswers: StepAnswersFile };

/** Dias locais com estudo, sem repetir: item de sessão concluído, resposta a exercício, revisão ou passo da aula, ou aula concluída. */
export function studiedDates({ sessions, assessments, progress, stepAnswers }: StudyRecords): string[] {
  const instants = [...assessments.map((a) => a.answeredAt), ...Object.values(progress.lessons).map((l) => l.completedAt), ...Object.values(stepAnswers.lessons).flatMap(stepInstants)];
  return [...new Set([...sessions.filter((s) => s.itemsDone > 0).map((s) => s.date), ...instants.map((at) => toLocalDate(new Date(at)))])];
}

/** Quando cada resposta aos passos de uma aula chegou. */
export function stepInstants(steps: StepAnswersFile["lessons"][string]): string[] {
  return Object.values(steps).flatMap(({ at }) => Object.values(at));
}

/** Maior sequência de dias seguidos sem estudo. */
export function longestGap(days: boolean[]): number {
  let longest = 0;
  let run = 0;
  for (const studied of days) {
    run = studied ? 0 : run + 1;
    longest = Math.max(longest, run);
  }
  return longest;
}

export function streakNote(days: boolean[], language: Language = "pt"): string | null {
  const before = days.slice(0, -1);
  if (!before.includes(true)) return null;
  let trailing = 0;
  while (trailing < before.length && before[before.length - 1 - trailing] === false) trailing++;
  const t = coreText(language);
  if (trailing < 3) return null;
  return days[days.length - 1] ? t.streak.back : t.streak.trailing(trailing);
}

export function planWeek(plan: Plan, today: string): { week: number; total: number } | null {
  if (!plan.startedOn || !plan.weeks) return null;
  const week = Math.floor(daysBetween(plan.startedOn, today) / 7) + 1;
  return { week: Math.min(Math.max(week, 1), plan.weeks), total: plan.weeks };
}

function latestCompletion(courseId: string, p: Progress): string | null {
  const prefix = `${courseId}/`;
  let latest: string | null = null;
  for (const [key, entry] of Object.entries(p.lessons)) {
    if (key.startsWith(prefix) && (latest === null || Date.parse(entry.completedAt) > Date.parse(latest))) latest = entry.completedAt;
  }
  return latest;
}

export function courseIdleDays(courseId: string, p: Progress, today: string): number | null {
  const latest = latestCompletion(courseId, p);
  return latest === null ? null : daysBetween(toLocalDate(new Date(latest)), today);
}

/** O instante mais recente entre a última mensagem da conversa do estudo, as aulas dele concluídas e as respostas a exercícios e cartões dele. */
export function lastCourseActivity(courseId: string, lastMessageAt: string | undefined, p: Progress, assessments: Assessment[]): string | null {
  const answers = assessments.flatMap(({ item, answeredAt }) => (item.courseId === courseId ? [answeredAt] : []));
  return [lastMessageAt, latestCompletion(courseId, p), ...answers].reduce<string | null>(
    (latest, at) => (at && (latest === null || Date.parse(at) > Date.parse(latest)) ? at : latest),
    null,
  );
}
