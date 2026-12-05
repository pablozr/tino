import { Rating, State, createEmptyCard, fsrs, generatorParameters } from "ts-fsrs";
import type { Card as FsrsCard } from "ts-fsrs";
import { lessonCards, lessonRefKey } from "../lesson/lesson.rules.ts";
import type { Lesson, LessonRef } from "../lesson/lesson.types.ts";
import { REVIEW_SCORE } from "./review.schema.ts";
import type { FsrsCardState, ReviewCard, ReviewState } from "./review.types.ts";

// Sem passos de minutos: numa sessão diária, um cartão novo avaliado Good não pode vencer em 10 min.
const scheduler = fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: false }));

export const REVIEW_TIME_LIMIT_MS = { selecao: 20_000, texto: 90_000 } as const;

/** Chave do cartão em `revisao.json`: `curso/aula#cartao`. */
export function reviewCardKey(ref: LessonRef, cardId: string): string {
  return `${lessonRefKey(ref)}#${cardId}`;
}

export function parseReviewCardKey(key: string): LessonRef & { cardId: string } {
  const [lessonKey = "", cardId = ""] = key.split("#");
  const [courseId = "", lessonId = ""] = lessonKey.split("/");
  return { courseId, lessonId, cardId };
}

export function emptyReviewState(): ReviewState {
  return { version: 1, cards: {} };
}

export function ratingFor(input: { score: number; kind: ReviewCard["kind"]; elapsedMs: number | null }): 1 | 2 | 3 | 4 {
  if (input.score < REVIEW_SCORE.partial) return Rating.Again;
  if (input.score < REVIEW_SCORE.right) return Rating.Hard;
  if (input.elapsedMs === null || input.elapsedMs > REVIEW_TIME_LIMIT_MS[input.kind]) return Rating.Good;
  return Rating.Easy;
}

function fromFsrs(card: FsrsCard): FsrsCardState {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    lastReview: card.last_review?.toISOString() ?? null,
  };
}

function toFsrs(s: FsrsCardState): FsrsCard {
  return {
    due: new Date(s.due),
    stability: s.stability,
    difficulty: s.difficulty,
    elapsed_days: s.elapsedDays,
    scheduled_days: s.scheduledDays,
    learning_steps: s.learningSteps,
    reps: s.reps,
    lapses: s.lapses,
    state: s.state as State,
    ...(s.lastReview === null ? {} : { last_review: new Date(s.lastReview) }),
  };
}

export function newReviewCard(kind: ReviewCard["kind"], now: Date): ReviewCard {
  return { kind, fsrs: fromFsrs(createEmptyCard(now)), pendingAssessmentId: null, log: [] };
}

export function applyRating(card: ReviewCard, rating: 1 | 2 | 3 | 4, now: Date, assessmentId: string | null): ReviewCard {
  const next = scheduler.next(toFsrs(card.fsrs), now, rating);
  return {
    ...card,
    fsrs: fromFsrs(next.card),
    pendingAssessmentId: null,
    log: [...card.log, { at: now.toISOString(), rating, assessmentId }],
  };
}

/** Chance estimada de lembrar do cartão em `now`; `null` enquanto o cartão é novo e nunca foi revisado. */
export function cardRetention(state: FsrsCardState, now: Date): number | null {
  if (state.state === State.New) return null;
  return scheduler.get_retrievability(toFsrs(state), now, false);
}

/** Cria os cartões da aula que ainda não existem; os existentes nunca são reajustados. */
export function seedCards(state: ReviewState, lesson: Lesson, courseId: string, firstScore: number | null, now: Date): ReviewState {
  const cards = { ...state.cards };
  for (const card of lessonCards(lesson)) {
    const key = reviewCardKey({ courseId, lessonId: lesson.id }, card.id);
    if (cards[key] !== undefined) continue;
    const fresh = newReviewCard(card.kind, now);
    cards[key] = firstScore === null ? fresh : applyRating(fresh, ratingFor({ score: firstScore, kind: card.kind, elapsedMs: null }), now, null);
  }
  return { ...state, cards };
}

/** Chaves dos cartões vencidos e sem correção pendente, os mais atrasados primeiro. */
export function dueCards(state: ReviewState, now: Date, limit = 10): string[] {
  return Object.entries(state.cards)
    .filter(([, card]) => card.pendingAssessmentId === null && new Date(card.fsrs.due) <= now)
    .sort(([, a], [, b]) => (a.fsrs.due < b.fsrs.due ? -1 : a.fsrs.due > b.fsrs.due ? 1 : 0))
    .slice(0, limit)
    .map(([key]) => key);
}
