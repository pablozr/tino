import { addDays, applyAssessment, buildFallbackSession, canReplaceSession, dueCards, lessonCards, lessonRefKey, materializeDraft, parseReviewCardKey, pickNextLesson, seedCards, toLocalDate } from "@tino/core";
import type { ReviewItem, ReviewState, TodaySession, TutorErrorKind, TutorPort, VaultPort } from "@tino/core";
import { refreshProfileAssessments } from "./refresh-profile-assessments.ts";
import { buildTrailView } from "./trail-view.ts";

const STALE_RUNNING_MS = 5 * 60 * 1000;
const DEFAULT_DAILY_MINUTES = 25;
const MAX_REVIEW_CARDS = 10;
const ACTIVE_COURSE_DAYS = 14;
const CARD_MINUTES = { selecao: 1, texto: 2 } as const;

const NOTICES: Record<TutorErrorKind, string> = {
  limit: "O orientador não respondeu (limite do plano). Sessão montada pelo app.",
  auth: "Para usar o orientador, abra o terminal, execute claude auth login e entre com sua conta do Claude no navegador. Você pode continuar a sessão montada pelo app.",
  network: "Sem conexão com o orientador. Sessão montada pelo app.",
  invalid: "O orientador devolveu uma sessão inválida. Sessão montada pelo app.",
  timeout: "O orientador demorou demais. Sessão montada pelo app.",
  unknown: "O orientador não respondeu. Sessão montada pelo app.",
};

/**
 * Garante a sessão do dia; chamadas simultâneas esperam a mesma execução. As gravações passam pela fila, o orientador roda fora dela
 * e o resultado é aplicado sobre a sessão relida. Não chamar `ensure` de dentro da fila: trava.
 */
export function createEnsureToday(deps: {
  vault: VaultPort;
  tutor: TutorPort;
  now: () => Date;
  log: (message: string) => void;
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
}): { ensure(): Promise<void> } {
  const { vault, tutor, now, log, serialize } = deps;
  let inflight: Promise<void> | null = null;

  function failed(session: TodaySession, errorKind: TutorErrorKind | null): TodaySession {
    return {
      ...session,
      notice: errorKind === null ? session.notice : NOTICES[errorKind],
      generation: { ...session.generation, state: "failed", finishedAt: now().toISOString(), errorKind },
    };
  }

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
    const released = stuck.flatMap(([key, card]) => {
      const a = assessments.get(card.pendingAssessmentId ?? "");
      if (a === undefined) return [[key, { ...card, pendingAssessmentId: null }] as const];
      if (a.status === "pendente") return [];
      return [[key, applyAssessment(card, a, new Date(a.gradedAt ?? now()))] as const];
    });
    return released.length === 0 ? state : { ...state, cards: { ...state.cards, ...Object.fromEntries(released) } };
  }

  /** Um item por aula com cartões vencidos; aulas concluídas antes dos cartões entram pelo cartão derivado do check. */
  async function buildReviews(): Promise<ReviewItem[]> {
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
    const usable = Object.entries(state.cards).filter(([key]) => {
      const { courseId, lessonId, cardId } = parseReviewCardKey(key);
      return lessons.get(lessonRefKey({ courseId, lessonId }))?.cards.some((card) => card.id === cardId) === true;
    });

    const byLesson = new Map<string, { courseId: string; lessonId: string; cardIds: string[] }>();
    for (const key of dueCards({ ...state, cards: Object.fromEntries(usable) }, at, await baseLessonKeys(progress, at), MAX_REVIEW_CARDS)) {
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
        cards: cards.map((card) => ({ id: card.id, kind: card.kind, prompt: card.prompt, ...(card.options ? { options: card.options } : {}), status: "pending" as const })),
      });
    }
    return reviews;
  }

  async function buildFallback(date: string): Promise<TodaySession> {
    const [{ courses }, progress, plan, reviews] = await Promise.all([vault.listCourses(), vault.readProgress(), vault.readPlan(), buildReviews()]);
    return buildFallbackSession({ date, nextLesson: pickNextLesson(courses, progress, plan?.currentCourse), reviews, reason: null });
  }

  /** Dentro da fila: arquiva o dia anterior, monta a reserva e, se couber gerar, grava `running`. */
  async function prepare(today: string): Promise<{ running: TodaySession; dailyMinutes: number } | null> {
    let session = await vault.readToday();
    if (session && session.date !== today) {
      await vault.archiveToday();
      session = null;
    }
    const profile = await vault.readProfile();

    if (session === null) {
      session = await buildFallback(today);
      await vault.writeToday(session);
      await refreshProfileAssessments(vault, now());
      if (profile === null) return null;
    } else {
      const { state, attemptedAt } = session.generation;
      if (state === "running") {
        if (attemptedAt !== null && now().getTime() - new Date(attemptedAt).getTime() > STALE_RUNNING_MS) {
          await vault.writeToday(failed(session, "timeout"));
        }
        return null;
      }
      if (state !== "skipped" || profile === null) return null;
    }

    const dailyMinutes = (await vault.readPlan())?.dailyMinutes ?? DEFAULT_DAILY_MINUTES;
    const running: TodaySession = { ...session, generation: { state: "running", attemptedAt: now().toISOString(), finishedAt: null, errorKind: null } };
    await vault.writeToday(running);
    return { running, dailyMinutes };
  }

  /** Dentro da fila: aplica o resultado do orientador sobre a sessão relida, sem desfazer o que mudou durante a chamada. */
  async function finish(running: TodaySession, dailyMinutes: number, date: string, result: Awaited<ReturnType<TutorPort["generateSession"]>>): Promise<void> {
    const current = (await vault.readToday()) ?? running;
    if (!result.ok) {
      await vault.writeToday(failed(current, result.error.kind));
      return;
    }

    const { courses } = await vault.listCourses();
    const draft = materializeDraft(result.value, courses, date, dailyMinutes, current.items.filter((item) => item.kind === "review"));
    if (!draft.ok) {
      log(`rascunho da sessão inválido: ${draft.error.message}`);
      await vault.writeToday(failed(current, "invalid"));
      return;
    }
    if (!canReplaceSession(current)) {
      await vault.writeToday(failed(current, null));
      return;
    }
    const finishedAt = now().toISOString();
    await vault.writeToday({ ...draft.value, generation: { state: "done", attemptedAt: running.generation.attemptedAt, finishedAt, errorKind: null } });
  }

  async function run(): Promise<void> {
    const today = toLocalDate(now());
    const started = await serialize(() => prepare(today));
    if (started === null) return;

    let result: Awaited<ReturnType<TutorPort["generateSession"]>>;
    try {
      result = await tutor.generateSession({ date: today, dailyMinutes: started.dailyMinutes, signal: AbortSignal.timeout(STALE_RUNNING_MS) });
    } catch (err) {
      log(`generateSession falhou: ${err instanceof Error ? err.message : String(err)}`);
      result = { ok: false, error: { kind: "unknown", message: "falha inesperada" } };
    }
    await serialize(() => finish(started.running, started.dailyMinutes, today, result));
  }

  return {
    ensure() {
      inflight ??= run().finally(() => {
        inflight = null;
      });
      return inflight;
    },
  };
}
