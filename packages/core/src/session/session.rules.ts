import type { LanguageValue as Language } from "../api/language.schema.ts";
import type { CourseSummary } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { LessonMeta, LessonRef } from "../lesson/lesson.types.ts";
import { coreText } from "../messages.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { ItemStatus, NextLesson, ReviewItem, SessionDraft, SessionItem, TodaySession } from "./session.types.ts";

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
  reviews: ReviewItem[];
  reason: string | null;
}): TodaySession {
  const { date, nextLesson, reviews, reason } = input;
  const items: SessionItem[] = [...reviews];
  if (nextLesson) items.push(lessonItem(1, nextLesson.ref, nextLesson.meta));

  let rationale = "Sessão montada pelo app: ainda não há aulas escritas.";
  if (reviews.length > 0 && nextLesson) rationale = `Sessão montada pelo app: revisão do dia e a próxima aula de ${nextLesson.courseTitle}.`;
  else if (reviews.length > 0) rationale = "Sessão montada pelo app: revisão do dia.";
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

/** As revisões entram primeiro e não contam no limite de minutos: o tempo delas já é decidido pelos cartões vencidos. */
export function materializeDraft(draft: SessionDraft, courses: CourseSummary[], date: string, dailyMinutes: number, reviews: ReviewItem[]): Result<TodaySession> {
  const lessons: SessionItem[] = [];
  for (const entry of draft.items) {
    const { courseId, lessonId } = entry.lessonRef;
    const meta = courses.find((c) => c.id === courseId)?.lessons.find((l) => l.id === lessonId);
    if (!meta) {
      return { ok: false, error: { path: "items", message: `A aula ${lessonRefKey(entry.lessonRef)} não existe ou ainda não foi escrita.` } };
    }
    lessons.push(lessonItem(lessons.length + 1, entry.lessonRef, meta));
  }
  const items = [...reviews, ...lessons];
  const total = lessons.reduce((sum, i) => sum + i.minutes, 0);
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

/** Traduz só a resposta da API: o arquivo do aluno continua com os textos canônicos em português. */
export function localizeSession(session: TodaySession, language: Language = "pt"): TodaySession {
  if (language === "pt") return session;
  const pt = coreText("pt");
  const t = coreText(language);
  let rationale = session.rationale;
  if (rationale === pt.session.rationaleNoLessons) rationale = t.session.rationaleNoLessons;
  else if (rationale === pt.session.rationaleReviewOnly) rationale = t.session.rationaleReviewOnly;
  else {
    const reviewAndLesson = /^Sessão montada pelo app: revisão do dia e a próxima aula de (.+)\.$/;
    const lessonOnly = /^Sessão montada pelo app: próxima aula de (.+)\.$/;
    const reviewMatch = reviewAndLesson.exec(rationale);
    const lessonMatch = lessonOnly.exec(rationale);
    if (reviewMatch?.[1]) rationale = t.session.rationaleReviewAndLesson(reviewMatch[1]);
    else if (lessonMatch?.[1]) rationale = t.session.rationaleLessonOnly(lessonMatch[1]);
  }
  return {
    ...session,
    rationale,
    items: session.items.map((item) => {
      const reviewPrefix = `${pt.session.reviewTitle("")}`;
      if (item.kind === "review" && item.title.startsWith(reviewPrefix)) {
        return { ...item, title: t.session.reviewTitle(item.title.slice(reviewPrefix.length)) };
      }
      if (item.kind === "lesson" && item.subtitle?.startsWith("Aula ")) {
        const separator = item.subtitle.indexOf(" · ");
        if (separator !== -1) return { ...item, subtitle: t.session.subtitle(item.subtitle.slice(5, separator), item.subtitle.slice(separator + 3)) };
      }
      return item;
    }),
  };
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
