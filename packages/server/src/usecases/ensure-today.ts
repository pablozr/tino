import { CARD_MINUTES, MAX_REVIEW_CARDS, addDays, applyAssessment, buildFallbackSession, cardQuestion, dueCards, lastCardAssessment, lessonCards, lessonRefKey, lessonsForDay, materializeDraft, nextCardQuestion, parseReviewCardKey, pickNextLesson, seedCards, studyDay, toLocalDate } from "@tino/core";
import type { ReviewItem, ReviewState, TodaySession, VaultPort } from "@tino/core";
import { readFragileSteps } from "./read-fragile-steps.ts";
import { readLessonCards } from "./read-lesson-cards.ts";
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

  /**
   * Uma falha no meio de uma correção em lote, ou um arquivo de avaliações em quarentena, deixa o cartão esperando para sempre.
   * Aplica a nota já gravada ou libera o cartão sem avaliação. Quem chama já está na fila de escrita.
   */
  async function releaseStuckCards(state: ReviewState): Promise<ReviewState> {
    const stuck = Object.entries(state.cards).filter(([, card]) => card.pendingAssessmentId !== null);
    if (stuck.length === 0) return state;
    const assessments = new Map((await vault.listAssessments()).map((a) => [a.id, a]));
    // A nota pode estar num arquivo que só uma versão mais nova do Tino abre: soltar o cartão perderia o vínculo com ela.
    const hidden = vault.issues().some(({ path, newer }) => newer && path.startsWith("avaliacoes/"));
    const cards = await readLessonCards(vault, stuck.map(([key]) => parseReviewCardKey(key)));
    const released = stuck.flatMap(([key, card]) => {
      const a = assessments.get(card.pendingAssessmentId ?? "");
      if (a === undefined) return hidden ? [] : [[key, { ...card, pendingAssessmentId: null }] as const];
      if (a.status === "pendente") {
        // A aula ainda tem o cartão, mas não o caso novo respondido: o corretor nunca vai ler essa resposta.
        const stored = a.item.target === "card" ? cards.get(lessonRefKey(a.item))?.get(a.item.cardId) : undefined;
        return stored && cardQuestion(stored, a.variant) === undefined ? [[key, { ...card, pendingAssessmentId: null }] as const] : [];
      }
      return [[key, applyAssessment(card, a)] as const];
    });
    return released.length === 0 ? state : { ...state, cards: { ...state.cards, ...Object.fromEntries(released) } };
  }

  /** Um item por aula com cartões vencidos; aulas concluídas antes dos cartões entram pelo cartão derivado do check. */
  async function buildReviews(archived: Set<string>): Promise<ReviewItem[]> {
    const at = now();
    const progress = await vault.readProgress();
    const stored = await vault.readReviewState();
    let state = await releaseStuckCards(stored);
    const repaired = state !== stored;
    const seededBefore = Object.keys(state.cards).length;
    const seededLessons = new Set(Object.keys(state.cards).map((cardKey) => lessonRefKey(parseReviewCardKey(cardKey))));
    for (const key of Object.keys(progress.lessons)) {
      if (seededLessons.has(key)) continue;
      const [courseId = "", lessonId = ""] = key.split("/");
      const lesson = await vault.readLesson({ courseId, lessonId });
      if (lesson.ok) state = seedCards(state, lesson.value, courseId, null, at);
    }
    if (repaired || Object.keys(state.cards).length !== seededBefore) await vault.writeReviewState(state);

    // Órfãos (aula ilegível ou cartão que saiu da aula) ficam no arquivo, mas não podem ocupar as vagas do corte.
    const refs = new Map(Object.keys(state.cards).map((key) => {
      const { courseId, lessonId } = parseReviewCardKey(key);
      return [lessonRefKey({ courseId, lessonId }), { courseId, lessonId }] as const;
    }));
    const lessons = new Map(await Promise.all([...refs].map(async ([key, ref]) => {
      const found = await vault.readLesson(ref);
      return [key, found.ok ? { title: found.value.title, cards: lessonCards(found.value) } : null] as const;
    })));
    // Cartão de curso arquivado continua agendado: só fica fora da sessão até desarquivar.
    const usable = Object.entries(state.cards).filter(([key]) => {
      const { courseId, lessonId, cardId } = parseReviewCardKey(key);
      return !archived.has(courseId) && lessons.get(lessonRefKey({ courseId, lessonId }))?.cards.some((card) => card.id === cardId) === true;
    });

    const assessments = await vault.listAssessments();
    const fragile = await readFragileSteps(vault, [...archived], assessments, at);
    const byLesson = new Map<string, { courseId: string; lessonId: string; cardIds: string[] }>();
    for (const key of dueCards({ ...state, cards: Object.fromEntries(usable) }, at, await baseLessonKeys(progress, at), MAX_REVIEW_CARDS, fragile.map(lessonRefKey))) {
      const { courseId, lessonId, cardId } = parseReviewCardKey(key);
      const lessonKey = lessonRefKey({ courseId, lessonId });
      const group = byLesson.get(lessonKey) ?? { courseId, lessonId, cardIds: [] };
      byLesson.set(lessonKey, { ...group, cardIds: [...group.cardIds, cardId] });
    }

    const reviews: ReviewItem[] = [];
    for (const [lessonKey, { courseId, lessonId, cardIds }] of byLesson) {
      const lesson = lessons.get(lessonKey);
      if (lesson == null) continue;
      const cards = lesson.cards.filter((card) => cardIds.includes(card.id));
      reviews.push({
        id: `review-${courseId}-${lessonId}`,
        kind: "review",
        title: `Revisão: ${lesson.title}`,
        minutes: cards.reduce((sum, card) => sum + CARD_MINUTES[card.kind], 0),
        status: "pending",
        lessonRef: { courseId, lessonId },
        cards: cards.map((card) => {
          const { prompt, options } = nextCardQuestion(card, lastCardAssessment(assessments, { courseId, lessonId }, card.id));
          return { id: card.id, kind: card.kind, prompt, ...(options ? { options } : {}), status: "pending" as const };
        }),
      });
    }
    return reviews;
  }

  async function buildSession(date: string): Promise<TodaySession> {
    const archived = new Set((await vault.readStudies()).archived);
    const [listed, progress, plan, { routine }, reviews] = await Promise.all([vault.listCourses(), vault.readProgress(), vault.readPlan(), vault.readRoutine(), buildReviews(archived)]);
    const courses = listed.courses.filter(({ id }) => !archived.has(id));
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
      const built = await buildSession(today);
      // Sem nada a planejar, não há o que gravar; a sessão é montada quando aparecer.
      if (built.items.length > 0) await vault.writeToday(built);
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
