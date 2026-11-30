import type { CourseSummary } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { Check, LessonMeta, LessonRef } from "../lesson/lesson.types.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { ItemStatus, NextLesson, SessionDraft, SessionItem, TodaySession } from "./session.types.ts";

const RECALL_MINUTES = 3;
const EXTRA_MINUTES = 5;

/** Primeira aula escrita do curso que ainda não foi concluída. */
export function nextPendingLesson(course: CourseSummary, progress: Progress): LessonMeta | undefined {
  return course.lessons.find((l) => progress.lessons[lessonRefKey({ courseId: course.id, lessonId: l.id })] === undefined);
}

function lastActivity(course: CourseSummary, progress: Progress): string | null {
  let latest: string | null = null;
  for (const l of course.lessons) {
    const at = progress.lessons[lessonRefKey({ courseId: course.id, lessonId: l.id })]?.completedAt;
    if (at !== undefined && (latest === null || at > latest)) latest = at;
  }
  return latest;
}

export function pickNextLesson(courses: CourseSummary[], progress: Progress, currentCourseId?: string): NextLesson | null {
  const candidates = courses.filter((c) => nextPendingLesson(c, progress) !== undefined).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let course = candidates.find((c) => c.id === currentCourseId);
  if (!course) {
    let latest: string | null = null;
    for (const c of candidates) {
      const at = lastActivity(c, progress);
      if (at !== null && (latest === null || at > latest)) {
        latest = at;
        course = c;
      }
    }
  }
  course ??= candidates[0];
  const meta = course ? nextPendingLesson(course, progress) : undefined;
  if (!course || !meta) return null;
  return { ref: { courseId: course.id, lessonId: meta.id }, meta, courseTitle: course.title };
}

export function pickRecallSource(progress: Progress): LessonRef | null {
  let best: { key: string; at: string } | null = null;
  for (const [key, entry] of Object.entries(progress.lessons)) {
    if (best === null || entry.completedAt > best.at || (entry.completedAt === best.at && key > best.key)) {
      best = { key, at: entry.completedAt };
    }
  }
  if (best === null) return null;
  const [courseId, lessonId] = best.key.split("/");
  return courseId && lessonId ? { courseId, lessonId } : null;
}

function lessonNumber(lessonId: string): string {
  return lessonId.split("-")[0] ?? lessonId;
}

function lessonItem(n: number, ref: LessonRef, meta: LessonMeta): SessionItem {
  return {
    id: `lesson-${n}`,
    kind: "lesson",
    title: meta.title,
    subtitle: `Aula ${lessonNumber(meta.id)} · ${meta.summary}`,
    minutes: meta.minutes,
    status: "pending",
    lessonRef: ref,
  };
}

export function buildFallbackSession(input: {
  date: string;
  nextLesson: NextLesson | null;
  recall: { ref: LessonRef; title: string; check: Check } | null;
  reason: string | null;
}): TodaySession {
  const { date, nextLesson, recall, reason } = input;
  const items: SessionItem[] = [];
  if (recall) {
    items.push({
      id: "recall-1",
      kind: "recall",
      title: "Pergunta de revisão",
      subtitle: recall.title,
      minutes: RECALL_MINUTES,
      status: "pending",
      lessonRef: recall.ref,
      question: recall.check.question,
      answer: recall.check.answer,
    });
  }
  if (nextLesson) items.push(lessonItem(1, nextLesson.ref, nextLesson.meta));

  let rationale = "Sessão montada pelo app: ainda não há aulas escritas.";
  if (recall && nextLesson) rationale = `Sessão montada pelo app: pergunta sobre a última aula e a próxima aula de ${nextLesson.courseTitle}.`;
  else if (recall) rationale = "Sessão montada pelo app: pergunta sobre a última aula.";
  else if (nextLesson) rationale = `Sessão montada pelo app: próxima aula de ${nextLesson.courseTitle}.`;

  return {
    version: 1,
    date,
    source: "fallback",
    rationale,
    notice: reason,
    generation: { state: "skipped", attemptedAt: null, finishedAt: null, errorKind: null },
    items,
  };
}

export function materializeDraft(draft: SessionDraft, courses: CourseSummary[], date: string, dailyMinutes: number): Result<TodaySession> {
  const items: SessionItem[] = [];
  const counters = { recall: 0, lesson: 0 };
  for (const entry of draft.items) {
    const { courseId, lessonId } = entry.lessonRef;
    const meta = courses.find((c) => c.id === courseId)?.lessons.find((l) => l.id === lessonId);
    if (!meta) {
      return { ok: false, error: { path: "items", message: `A aula ${lessonRefKey(entry.lessonRef)} não existe ou ainda não foi escrita.` } };
    }
    const n = ++counters[entry.kind];
    if (entry.kind === "recall") {
      items.push({
        id: `recall-${n}`,
        kind: "recall",
        title: "Pergunta de revisão",
        subtitle: meta.title,
        minutes: RECALL_MINUTES,
        status: "pending",
        lessonRef: entry.lessonRef,
        question: entry.question,
        answer: entry.answer,
      });
    } else {
      items.push(lessonItem(n, entry.lessonRef, meta));
    }
  }
  const total = items.reduce((sum, i) => sum + i.minutes, 0);
  if (total > dailyMinutes + EXTRA_MINUTES) {
    return { ok: false, error: { path: "items", message: `A sessão tem ${total} min, acima do limite de ${dailyMinutes + EXTRA_MINUTES} min (${dailyMinutes} do plano + ${EXTRA_MINUTES}).` } };
  }
  return {
    ok: true,
    value: {
      version: 1,
      date,
      source: "agent",
      rationale: draft.rationale,
      notice: null,
      generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
      items,
    },
  };
}

export function canReplaceSession(s: TodaySession): boolean {
  return s.items.every((i) => i.status !== "done");
}

export function setItemStatus(s: TodaySession, id: string, status: ItemStatus): Result<TodaySession> {
  if (!s.items.some((i) => i.id === id)) return { ok: false, error: { path: "id", message: `Item "${id}" não existe na sessão.` } };
  return { ok: true, value: { ...s, items: s.items.map((i) => (i.id === id ? { ...i, status } : i)) } };
}

export function remainingItems(s: TodaySession): number {
  return s.items.filter((i) => i.status === "pending").length;
}

export function firstPendingItem(s: TodaySession): SessionItem | null {
  return s.items.find((i) => i.status === "pending") ?? null;
}
