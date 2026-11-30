import { describe, expect, it } from "vitest";
import { sampleCards, sampleLesson } from "../lesson/lesson.test-data.ts";
import { REVIEW_TIME_LIMIT_MS, applyRating, dueCards, emptyReviewState, newReviewCard, ratingFor, seedCards } from "./review.rules.ts";
import { reviewStateSchema } from "./review.schema.ts";
import type { ReviewState } from "./review.types.ts";

const now = new Date("2026-11-30T09:00:00.000Z");
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);

describe("ratingFor", () => {
  it("mapeia a nota para Again, Hard, Good e Easy nas fronteiras", () => {
    const rate = (score: number, elapsedMs: number | null = 1000) => ratingFor({ score, kind: "texto", elapsedMs });
    expect(rate(0)).toBe(1);
    expect(rate(49)).toBe(1);
    expect(rate(50)).toBe(2);
    expect(rate(79)).toBe(2);
    expect(rate(80)).toBe(4);
    expect(rate(100)).toBe(4);
  });

  it("sem tempo ou acima do limite do tipo, nota alta vale Good", () => {
    expect(ratingFor({ score: 100, kind: "texto", elapsedMs: null })).toBe(3);
    expect(ratingFor({ score: 100, kind: "selecao", elapsedMs: REVIEW_TIME_LIMIT_MS.selecao + 1 })).toBe(3);
    expect(ratingFor({ score: 100, kind: "selecao", elapsedMs: REVIEW_TIME_LIMIT_MS.selecao })).toBe(4);
    expect(ratingFor({ score: 100, kind: "texto", elapsedMs: REVIEW_TIME_LIMIT_MS.selecao + 1 })).toBe(4);
  });
});

describe("applyRating", () => {
  it("Again vence antes de Easy, registra no log e limpa a pendência", () => {
    const base = { ...newReviewCard("texto", now), pendingAssessmentId: "a1" };
    const again = applyRating(base, 1, now, "a1");
    const easy = applyRating(base, 4, now, "a1");
    expect(new Date(again.fsrs.due).getTime()).toBeLessThan(new Date(easy.fsrs.due).getTime());
    expect(again.pendingAssessmentId).toBeNull();
    expect(again.log).toEqual([{ at: now.toISOString(), rating: 1, assessmentId: "a1" }]);
    expect(again.fsrs.reps).toBe(1);
    expect(again.fsrs.lastReview).toBe(now.toISOString());
  });

  it("sem passos de minutos, Good num cartão novo vence em dias", () => {
    const good = applyRating(newReviewCard("texto", now), 3, now, null);
    expect(new Date(good.fsrs.due).getTime() - now.getTime()).toBeGreaterThanOrEqual(86_400_000);
  });

  it("o estado sobrevive à serialização em JSON e ao schema", () => {
    const state: ReviewState = { version: 1, cards: { "sistemas-distribuidos/03-filas#chave": applyRating(newReviewCard("texto", now), 3, now, null) } };
    const roundTrip = reviewStateSchema.parse(JSON.parse(JSON.stringify(state)));
    expect(roundTrip).toEqual(state);
    const next = applyRating(roundTrip.cards["sistemas-distribuidos/03-filas#chave"]!, 3, later(5), null);
    expect(next.fsrs.reps).toBe(2);
  });
});

describe("seedCards", () => {
  const lesson = sampleLesson({ cards: sampleCards() });

  it("cria os cartões que faltam, novos e vencidos já, quando não há nota", () => {
    const state = seedCards(emptyReviewState(), lesson, "sistemas-distribuidos", null, now);
    expect(Object.keys(state.cards)).toEqual(["sistemas-distribuidos/03-filas#entrega", "sistemas-distribuidos/03-filas#chave", "sistemas-distribuidos/03-filas#estado"]);
    expect(state.cards["sistemas-distribuidos/03-filas#entrega"]).toMatchObject({ kind: "selecao", fsrs: { due: now.toISOString(), reps: 0 } });
  });

  it("com nota, aplica o primeiro rating (nota baixa vence antes de nota alta)", () => {
    const low = seedCards(emptyReviewState(), lesson, "sistemas-distribuidos", 20, now);
    const high = seedCards(emptyReviewState(), lesson, "sistemas-distribuidos", 95, now);
    const key = "sistemas-distribuidos/03-filas#chave";
    expect(low.cards[key]!.log[0]?.rating).toBe(1);
    expect(high.cards[key]!.log[0]?.rating).toBe(3);
    expect(low.cards[key]!.fsrs.due < high.cards[key]!.fsrs.due).toBe(true);
  });

  it("nunca reajusta um cartão existente", () => {
    const first = seedCards(emptyReviewState(), lesson, "sistemas-distribuidos", null, now);
    const again = seedCards(first, lesson, "sistemas-distribuidos", 10, later(1));
    expect(again).toEqual(first);
  });

  it("aula antiga usa o check como cartão único e aula sem check não cria nada", () => {
    const old = seedCards(emptyReviewState(), sampleLesson(), "sistemas-distribuidos", null, now);
    expect(Object.keys(old.cards)).toEqual(["sistemas-distribuidos/03-filas#check"]);
    const { check: _check, ...noCheck } = sampleLesson();
    expect(seedCards(emptyReviewState(), noCheck, "sistemas-distribuidos", null, now).cards).toEqual({});
  });
});

describe("dueCards", () => {
  function stateWithDues(dues: Record<string, string>, pending: string[] = []): ReviewState {
    const cards = Object.fromEntries(
      Object.entries(dues).map(([key, due]) => {
        const card = newReviewCard("texto", now);
        return [key, { ...card, fsrs: { ...card.fsrs, due }, pendingAssessmentId: pending.includes(key) ? "a1" : null }];
      }),
    );
    return { version: 1, cards };
  }

  it("só traz vencidos, do mais atrasado para o menos", () => {
    const state = stateWithDues({
      "c/01-a#x": "2026-11-29T09:00:00.000Z",
      "c/01-a#y": "2026-11-20T09:00:00.000Z",
      "c/01-a#z": "2026-12-05T09:00:00.000Z",
      "c/01-a#w": now.toISOString(),
    });
    expect(dueCards(state, now)).toEqual(["c/01-a#y", "c/01-a#x", "c/01-a#w"]);
  });

  it("deixa de fora o cartão com correção pendente", () => {
    const state = stateWithDues({ "c/01-a#x": "2026-11-29T09:00:00.000Z", "c/01-a#y": "2026-11-28T09:00:00.000Z" }, ["c/01-a#y"]);
    expect(dueCards(state, now)).toEqual(["c/01-a#x"]);
  });

  it("limita a 10 por padrão, mantendo os mais atrasados", () => {
    const dues = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c/01-a#k${String(i).padStart(2, "0")}`, `2026-11-${String(10 + i).padStart(2, "0")}T09:00:00.000Z`]));
    const due = dueCards(stateWithDues(dues), now);
    expect(due).toHaveLength(10);
    expect(due[0]).toBe("c/01-a#k00");
    expect(dueCards(stateWithDues(dues), now, 3)).toHaveLength(3);
  });
});
