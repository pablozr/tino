import type { CourseSummary } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import { courseIdleDays, courseProgress } from "../progress/progress.rules.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { SessionItem, TodaySession } from "../session/session.types.ts";
import type { Board, BoardCard, BoardLane } from "./board.types.ts";

function buildLane(course: CourseSummary, progress: Progress, scheduled: SessionItem[], todayDate: string): BoardLane {
  const columns: BoardLane["columns"] = { saved: [], todo: [], week: [], done: [] };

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
    };
    if (completedAt !== null) {
      columns.done.push(card);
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
      title: item.kind === "review" ? (item.cards.length === 1 ? "Revisão · 1 cartão" : `Revisão · ${item.cards.length} cartões`) : (item.subtitle ?? item.title),
      minutes: item.minutes,
      lessonRef: item.lessonRef,
      scheduledFor: todayDate,
      completedAt: null,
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
    });
  }

  const { done, total } = courseProgress(course, progress);
  return { courseId: course.id, title: course.title, done, total, idleDays: courseIdleDays(course.id, progress, todayDate), columns };
}

export function buildBoard(input: { courses: CourseSummary[]; progress: Progress; today: TodaySession | null; todayDate: string }): Board {
  const { courses, progress, today, todayDate } = input;
  const scheduled = (today?.items ?? []).filter((i) => i.status !== "done");
  const lanes = courses.map((course) => buildLane(course, progress, scheduled, todayDate));
  const pending = lanes.reduce((sum, lane) => sum + lane.columns.todo.length + lane.columns.week.length, 0);
  return { pending, lanes };
}
