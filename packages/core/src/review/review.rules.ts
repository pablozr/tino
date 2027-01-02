import { Rating, State, createEmptyCard, fsrs, generatorParameters } from "ts-fsrs";
import type { Card as FsrsCard } from "ts-fsrs";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Confidence } from "../calibration/calibration.types.ts";
import { lessonCards, lessonRefKey } from "../lesson/lesson.rules.ts";
import type { Lesson, LessonRef } from "../lesson/lesson.types.ts";
import { addDays, daysBetween, toLocalDate } from "../shared/date.rules.ts";
import { REVIEW_SCORE } from "./review.schema.ts";
import type { FsrsCardState, ReviewCard, ReviewState } from "./review.types.ts";

// Sem passos de minutos: numa sessão diária, um cartão novo avaliado Good não pode vencer em 10 min.
const scheduler = fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: false }));

export const REVIEW_TIME_LIMIT_MS = { selecao: 20_000, texto: 90_000 } as const;

/** Tempo estimado de um cartão e quantos cabem na revisão de um dia. */
export const CARD_MINUTES = { selecao: 1, texto: 2 } as const;
export const MAX_REVIEW_CARDS = 10;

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

export function ratingFor(input: { score: number; kind: ReviewCard["kind"]; elapsedMs: number | null; confidence?: Confidence }): 1 | 2 | 3 | 4 {
  if (input.score < REVIEW_SCORE.partial) return Rating.Again;
  if (input.score < REVIEW_SCORE.right) return Rating.Hard;
  if (input.confidence === "chute") return Rating.Hard;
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
  const last = card.fsrs.lastReview === null ? null : new Date(card.fsrs.lastReview);
  // O ts-fsrs recusa uma revisão anterior à última, o que acontece se o relógio voltar: nesse caso, conta como no mesmo instante.
  const next = scheduler.next(toFsrs(card.fsrs), last !== null && last > now ? last : now, rating);
  return {
    ...card,
    fsrs: fromFsrs(next.card),
    pendingAssessmentId: null,
    log: [...card.log, { at: now.toISOString(), rating, assessmentId }],
  };
}

/**
 * Reagenda o cartão com a nota de uma avaliação corrigida, a partir do dia da resposta: a correção pode sair dias depois, e é
 * na resposta que a pessoa lembrou. Se o histórico já tem essa avaliação, ou ela não traz nota, só libera o cartão: a mesma nota
 * nunca conta duas vezes.
 */
export function applyAssessment(card: ReviewCard, assessment: Pick<Assessment, "id" | "answer" | "answeredAt" | "elapsedMs" | "score">): ReviewCard {
  const { id, score, elapsedMs, answer, answeredAt } = assessment;
  if (score === null || card.log.some((entry) => entry.assessmentId === id)) return { ...card, pendingAssessmentId: null };
  return applyRating(card, ratingFor({ score, kind: card.kind, elapsedMs, confidence: answer.confidence }), new Date(answeredAt), id);
}

/** Chance estimada de lembrar do cartão em `now`; `null` enquanto o cartão é novo e nunca foi revisado. */
export function cardRetention(state: FsrsCardState, now: Date): number | null {
  if (state.state === State.New) return null;
  return scheduler.get_retrievability(toFsrs(state), now, false);
}

/** Cria os cartões da aula que ainda não existem; os existentes nunca são reajustados. */
export function seedCards(state: ReviewState, lesson: Lesson, courseId: string, firstScore: number | null, now: Date, confidence?: Confidence): ReviewState {
  const cards = { ...state.cards };
  for (const card of lessonCards(lesson)) {
    const key = reviewCardKey({ courseId, lessonId: lesson.id }, card.id);
    if (cards[key] !== undefined) continue;
    const fresh = newReviewCard(card.kind, now);
    cards[key] = firstScore === null ? fresh : applyRating(fresh, ratingFor({ score: firstScore, kind: card.kind, elapsedMs: null, confidence }), now, null);
  }
  return { ...state, cards };
}

/**
 * Dia local da próxima revisão e quantos cartões vencem até esse dia, no máximo os de uma sessão, contando só os cartões sem correção pendente. Só lê, não reagenda.
 * Com a sessão de hoje já montada, o que vence hoje só entra amanhã. O cartão de `revisitLessonKeys` não espera o vencimento.
 */
export function nextReviewDay(state: ReviewState, today: string, todayBuilt: boolean, revisitLessonKeys: readonly string[] = []): { date: string; cards: number } | null {
  const open = Object.entries(state.cards).filter(([, card]) => card.pendingAssessmentId === null);
  const revisit = revisitCards(open, revisitLessonKeys);
  const tomorrow = addDays(today, 1);
  const days = open.map(([key, card]) => {
    const day = toLocalDate(new Date(card.fsrs.due));
    return revisit.has(key) && day > tomorrow ? tomorrow : day;
  });
  if (days.length === 0) return null;
  const soonest = todayBuilt ? addDays(today, 1) : today;
  const earliest = days.reduce((min, day) => (day < min ? day : min));
  const date = earliest < soonest ? soonest : earliest;
  return { date, cards: Math.min(days.filter((day) => day <= date).length, MAX_REVIEW_CARDS) };
}

const EARLY_MAX_CARDS = 3;
const EARLY_WINDOW_DAYS = 2;
const REVISIT_MAX_LESSONS = 3;

const byDue = ([, a]: [string, ReviewCard], [, b]: [string, ReviewCard]) => (a.fsrs.due < b.fsrs.due ? -1 : a.fsrs.due > b.fsrs.due ? 1 : 0);
const lessonKeyOf = ([key]: [string, ReviewCard]) => lessonRefKey(parseReviewCardKey(key));

/** O cartão que vence primeiro de cada aula com passo frágil, até 3 aulas, na ordem de `lessonKeys`. */
function revisitCards(open: [string, ReviewCard][], lessonKeys: readonly string[]): Set<string> {
  const first = [...new Set(lessonKeys)].flatMap((lessonKey) => open.filter((entry) => lessonKeyOf(entry) === lessonKey).sort(byDue).slice(0, 1));
  return new Set(first.slice(0, REVISIT_MAX_LESSONS).map(([key]) => key));
}

/**
 * Chaves dos cartões sem correção pendente: primeiro os vencidos, os das aulas-base do próximo passo na frente e depois
 * os mais atrasados; sobrando espaço, até 3 cartões dessas aulas que vencem em até 2 dias entram antecipados.
 * Antes de todos vem um cartão de cada aula de `revisitLessonKeys` (as que têm passo frágil), mesmo que ainda não vença.
 * O cartão já avaliado hoje não volta hoje, nem se a sessão do dia for montada de novo.
 */
export function dueCards(state: ReviewState, now: Date, baseLessonKeys: ReadonlySet<string>, limit = MAX_REVIEW_CARDS, revisitLessonKeys: readonly string[] = []): string[] {
  const today = toLocalDate(now);
  const ratedToday = (card: ReviewCard) => card.fsrs.lastReview !== null && toLocalDate(new Date(card.fsrs.lastReview)) === today;
  const open = Object.entries(state.cards).filter(([, card]) => card.pendingAssessmentId === null && !ratedToday(card));
  const isBase = (entry: [string, ReviewCard]) => baseLessonKeys.has(lessonKeyOf(entry));
  const revisit = revisitCards(open, revisitLessonKeys);
  const isRevisit = ([key]: [string, ReviewCard]) => revisit.has(key);
  // Por dia local, como em `nextReviewDay`: a sessão da manhã já leva o que vence à noite.
  const dueDay = ([, card]: [string, ReviewCard]) => toLocalDate(new Date(card.fsrs.due));
  const lastEarlyDay = addDays(today, EARLY_WINDOW_DAYS);

  const due = open
    .filter((entry) => isRevisit(entry) || dueDay(entry) <= today)
    .sort((a, b) => Number(isRevisit(b)) - Number(isRevisit(a)) || Number(isBase(b)) - Number(isBase(a)) || byDue(a, b))
    .slice(0, limit)
    .map(([key]) => key);

  const room = Math.min(EARLY_MAX_CARDS, limit - due.length);
  const early = open
    .filter((entry) => !isRevisit(entry) && dueDay(entry) > today && dueDay(entry) <= lastEarlyDay)
    .filter(isBase)
    .sort(byDue)
    .slice(0, Math.max(0, room))
    .map(([key]) => key);
  return [...due, ...early];
}

/** Dias sem ver o cartão a partir dos quais acertar mostra que o aluno aprendeu, e não só que acabou de ler. */
export const DELAYED_RECALL_DAYS = 7;

/** Dias locais entre duas respostas. */
export function daysBetweenReviews(previousAt: string, at: string): number {
  return daysBetween(toLocalDate(new Date(previousAt)), toLocalDate(new Date(at)));
}

/**
 * Respostas do curso desde `since` dadas `DELAYED_RECALL_DAYS` ou mais depois da resposta anterior ao mesmo cartão, e quantas
 * foram lembradas (Good ou Easy). A primeira resposta fica de fora: o arquivo não guarda quando o cartão foi visto antes dela.
 */
export function delayedRecall(state: ReviewState, courseId: string, since: string): { graded: number; right: number } {
  const delayed = Object.entries(state.cards)
    .filter(([key]) => parseReviewCardKey(key).courseId === courseId)
    .flatMap(([, card]) => card.log.filter((entry, i) => {
      const previous = card.log[i - 1];
      return previous !== undefined && toLocalDate(new Date(entry.at)) >= since && daysBetweenReviews(previous.at, entry.at) >= DELAYED_RECALL_DAYS;
    }));
  return { graded: delayed.length, right: delayed.filter((entry) => entry.rating >= Rating.Good).length };
}
