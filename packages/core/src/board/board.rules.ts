import type { LanguageValue as Language } from "../api/language.schema.ts";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import { coreText } from "../messages.ts";
import { courseIdleDays, courseProgress } from "../progress/progress.rules.ts";
import type { Progress } from "../progress/progress.types.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import type { SavedItem } from "../saved/saved.types.ts";
import type { SessionItem, TodaySession } from "../session/session.types.ts";
import type { Board, BoardCard, BoardLane } from "./board.types.ts";

function buildLane(course: CourseSummary, progress: Progress, scheduled: SessionItem[], graded: { item: Assessment["item"]; score: number }[], todayDate: string, language: Language): BoardLane {
  const columns: BoardLane["columns"] = { saved: [], todo: [], week: [], done: [] };
  const courseGraded = graded.filter((a) => a.item.courseId === course.id);
  // aula -> cartão (ou "exercise") -> última nota; a lista vem em ordem cronológica, então o último set vence
  const latest = new Map<string, Map<string, number>>();
  for (const a of courseGraded) {
    const byItem = latest.get(a.item.lessonId) ?? new Map<string, number>();
    byItem.set(a.item.target === "card" ? a.item.cardId : "exercise", a.score);
    latest.set(a.item.lessonId, byItem);
  }

  for (const lesson of course.lessons) {
    const ref = { courseId: course.id, lessonId: lesson.id };
    const completedAt = progress.lessons[lessonRefKey(ref)]?.completedAt ?? null;
    const card: BoardCard = {
      id: `lesson:${course.id}/${lesson.id}`,
      kind: "lesson",
      title: lesson.title,
      minutes: lesson.minutes,
      lessonRef: ref,
      scheduledFor: null,
      completedAt,
      result: null,
      saved: null,
    };
    if (completedAt !== null) {
      const scores = [...(latest.get(lesson.id)?.values() ?? [])];
      const result = scores.length === 0
        ? null
        : { right: scores.filter((s) => s >= REVIEW_SCORE.right).length, total: scores.length, backToReview: scores.some((s) => s < REVIEW_SCORE.partial) };
      columns.done.push({ ...card, result });
    } else if (scheduled.some((i) => i.kind === "lesson" && i.lessonRef.courseId === course.id && i.lessonRef.lessonId === lesson.id)) {
      columns.week.push({ ...card, scheduledFor: todayDate });
    } else {
      columns.todo.push(card);
    }
  }
  columns.done.sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));

  for (const item of scheduled) {
    if (item.kind === "lesson" || item.lessonRef.courseId !== course.id) continue;
    columns.week.push({
      id: `recall:${item.id}`,
      kind: "recall",
      title: item.kind === "review" ? coreText(language).board.review(item.cards.length) : (item.subtitle ?? item.title),
      minutes: item.minutes,
      lessonRef: item.lessonRef,
      scheduledFor: todayDate,
      completedAt: null,
      result: null,
      saved: null,
    });
  }

  for (const planned of course.planned) {
    columns.todo.push({
      id: `planned:${course.id}/${planned.id}`,
      kind: "planned",
      title: planned.title,
      minutes: planned.minutes ?? null,
      lessonRef: null,
      scheduledFor: null,
      completedAt: null,
      result: null,
      saved: null,
    });
  }

  const accuracy = courseGraded.length === 0 ? null : Math.round(courseGraded.reduce((sum, a) => sum + a.score, 0) / courseGraded.length);
  const { done, total } = courseProgress(course, progress);
  return { courseId: course.id, title: course.title, done, total, idleDays: courseIdleDays(course.id, progress, todayDate), accuracy, columns };
}

function savedCard(item: SavedItem): BoardCard {
  return {
    id: `saved:${item.id}`,
    kind: "saved",
    title: item.title,
    minutes: null,
    lessonRef: null,
    scheduledFor: null,
    completedAt: null,
    result: null,
    saved: { id: item.id, kind: item.kind, url: item.url, savedAt: item.savedAt },
  };
}

export function buildBoard(input: { courses: CourseSummary[]; progress: Progress; today: TodaySession | null; assessments: Assessment[]; saved: SavedItem[]; todayDate: string; language?: Language }): Board {
  const { courses, progress, today, assessments, saved, todayDate } = input;
  const language = input.language ?? "pt";
  const graded = assessments.flatMap((a) => (a.status === "corrigida" && a.score !== null ? [{ item: a.item, score: a.score }] : []));
  const scheduled = (today?.items ?? []).filter((i) => i.status !== "done");
  const lanes = courses.map((course) => buildLane(course, progress, scheduled, graded, todayDate, language));
  const inbox: BoardCard[] = [];
  // mais novo primeiro; curso inexistente cai na inbox
  for (const item of saved.filter((s) => s.status === "open").sort((a, b) => b.savedAt.localeCompare(a.savedAt))) {
    const lane = lanes.find((l) => l.courseId === item.courseId);
    (lane ? lane.columns.saved : inbox).push(savedCard(item));
  }
  const pending = lanes.reduce((sum, lane) => sum + lane.columns.saved.length + lane.columns.todo.length + lane.columns.week.length, inbox.length);
  return { pending, inbox, lanes };
}
