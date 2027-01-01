import { CARD_MINUTES, MAX_REVIEW_CARDS, addDays, buildFallbackSession, dueCards, lessonCards, lessonRefKey, lessonsForDay, materializeDraft, parseReviewCardKey, pickNextLesson, seedCards, studyDay, toLocalDate } from "@tino/core";
import type { ReviewItem, TodaySession, VaultPort } from "@tino/core";
import { refreshProfileAssessments } from "./refresh-profile-assessments.ts";
import { buildTrailView } from "./trail-view.ts";

const ACTIVE_COURSE_DAYS = 14;

/**
 * Garante a sessão do dia pelas regras do app, sem IA; chamadas simultâneas esperam a mesma execução.
 * Roda inteira dentro da fila: não chamar `ensure` de dentro dela, trava.
 */
export function createEnsureToday(deps: {
  vault: VaultPort;
  now: () => Date;
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
}): { ensure(): Promise<void> } {
  const { vault, now, serialize } = deps;
  let inflight: Promise<void> | null = null;

  /** Aulas dos conceitos que o próximo passo de cada curso ativo exige; curso ativo = aula concluída nos últimos 14 dias ou curso atual. */
  async function baseLessonKeys(progress: Awaited<ReturnType<VaultPort["readProgress"]>>, at: Date): Promise<Set<string>> {
    const since = addDays(toLocalDate(at), -ACTIVE_COURSE_DAYS);
    const activeCourses = new Set<string>();
    for (const [key, { completedAt }] of Object.entries(progress.lessons)) {
      if (toLocalDate(new Date(completedAt)) >= since) activeCourses.add(key.split("/")[0] ?? "");
    }
    const current = (await vault.readPlan())?.currentCourse;
    if (current !== undefined) activeCourses.add(current);

    const keys = new Set<string>();
    const trails = await Promise.all([...activeCourses].map((courseId) => buildTrailView(vault, courseId, at)));
    for (const trail of trails) {
      if (trail?.next == null) continue;
      const nodes = trail.units.flatMap((unit) => unit.nodes.map((node) => ({ lessonId: unit.lessonId, node })));
      const requires = new Set(nodes.find(({ node }) => node.id === trail.next?.nodeId)?.node.requires);
      for (const { lessonId, node } of nodes) {
        if (requires.has(node.id)) keys.add(lessonRefKey({ courseId: trail.courseId, lessonId }));
      }
    }
    return keys;
  }

  /** Um item por aula com cartões vencidos; aulas concluídas antes dos cartões entram pelo cartão derivado do check. */
  async function buildReviews(): Promise<ReviewItem[]> {
    const at = now();
    const progress = await vault.readProgress();
    let state = await vault.readReviewState();
    const seededBefore = Object.keys(state.cards).length;
    const seededLessons = new Set(Object.keys(state.cards).map((cardKey) => lessonRefKey(parseReviewCardKey(cardKey))));
    for (const key of Object.keys(progress.lessons)) {
      if (seededLessons.has(key)) continue;
      const [courseId = "", lessonId = ""] = key.split("/");
      const lesson = await vault.readLesson({ courseId, lessonId });
      if (lesson.ok) state = seedCards(state, lesson.value, courseId, null, at);
    }
    if (Object.keys(state.cards).length !== seededBefore) await vault.writeReviewState(state);

    const byLesson = new Map<string, { courseId: string; lessonId: string; cardIds: string[] }>();
    for (const key of dueCards(state, at, await baseLessonKeys(progress, at), MAX_REVIEW_CARDS)) {
      const { courseId, lessonId, cardId } = parseReviewCardKey(key);
      const lessonKey = lessonRefKey({ courseId, lessonId });
      const group = byLesson.get(lessonKey) ?? { courseId, lessonId, cardIds: [] };
      byLesson.set(lessonKey, { ...group, cardIds: [...group.cardIds, cardId] });
    }

    const reviews: ReviewItem[] = [];
    for (const { courseId, lessonId, cardIds } of byLesson.values()) {
      const lesson = await vault.readLesson({ courseId, lessonId });
      if (!lesson.ok) continue;
      const cards = lessonCards(lesson.value).filter((card) => cardIds.includes(card.id));
      if (cards.length === 0) continue;
      reviews.push({
        id: `review-${courseId}-${lessonId}`,
        kind: "review",
        title: `Revisão: ${lesson.value.title}`,
        minutes: cards.reduce((sum, card) => sum + CARD_MINUTES[card.kind], 0),
        status: "pending",
        lessonRef: { courseId, lessonId },
        cards: cards.map((card) => ({ id: card.id, kind: card.kind, prompt: card.prompt, ...(card.options ? { options: card.options } : {}), status: "pending" as const })),
      });
    }
    return reviews;
  }

  async function buildSession(date: string): Promise<TodaySession> {
    const [{ courses }, progress, plan, { routine }, reviews] = await Promise.all([vault.listCourses(), vault.readProgress(), vault.readPlan(), vault.readRoutine(), buildReviews()]);
    const nextLesson = pickNextLesson(courses, progress, plan?.currentCourse);
    const session = buildFallbackSession({ date, nextLesson, reviews, reason: null });
    const course = courses.find(({ id }) => id === nextLesson?.ref.courseId);
    if (!course) return session;

    // Dia livre não tem minutos: fica só a próxima aula, para quem quiser estudar assim mesmo.
    const minutes = studyDay(routine, plan?.dailyMinutes, date).minutes ?? 0;
    const lessons = lessonsForDay(course, progress, minutes);
    if (lessons.length < 2) return session;
    const items = lessons.map(({ id }) => ({ kind: "lesson" as const, lessonRef: { courseId: course.id, lessonId: id } }));
    const full = materializeDraft({ rationale: session.rationale, items }, courses, date, minutes, reviews);
    return full.ok ? { ...session, items: full.value.items } : session;
  }

  async function prepare(): Promise<void> {
    const today = toLocalDate(now());
    const session = await vault.readToday();
    if (session?.date !== today) {
      if (session) await vault.archiveToday();
      await vault.writeToday(await buildSession(today));
      await refreshProfileAssessments(vault, now());
      return;
    }
    // Uma versão anterior pode ter fechado esperando o orientador, que não responde mais aqui.
    if (session.generation.state === "running") {
      await vault.writeToday({ ...session, generation: { state: "skipped", attemptedAt: null, finishedAt: null, errorKind: null } });
      return;
    }
    if (session.source === "fallback" && session.items.length === 0) {
      const built = await buildSession(today);
      if (built.items.length > 0) await vault.writeToday(built);
    }
  }

  return {
    ensure() {
      inflight ??= serialize(prepare).finally(() => {
        inflight = null;
      });
      return inflight;
    },
  };
}
