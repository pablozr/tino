import { describe, expect, it } from "vitest";
import { sampleCards, sampleLesson } from "../lesson/lesson.test-data.ts";
import { addDays, toLocalDate } from "../shared/date.rules.ts";
import { REVIEW_TIME_LIMIT_MS, applyRating, delayedRecall, dueCards, emptyReviewState, newReviewCard, nextReviewDay, ratingFor, seedCards } from "./review.rules.ts";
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

  it("acerto marcado como chute vale no máximo Hard, sem proteger erro", () => {
    const guess = (score: number) => ratingFor({ score, kind: "texto", elapsedMs: 1000, confidence: "chute" });
    expect(guess(100)).toBe(2);
    expect(guess(60)).toBe(2);
    expect(guess(10)).toBe(1);
  });

  it("acho e certeza não limitam o rating", () => {
    expect(ratingFor({ score: 100, kind: "texto", elapsedMs: 1000, confidence: "acho" })).toBe(4);
    expect(ratingFor({ score: 100, kind: "texto", elapsedMs: 1000, confidence: "certeza" })).toBe(4);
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

  it("com o relógio atrasado em relação à última revisão, ainda reagenda", () => {
    const reviewed = applyRating(newReviewCard("texto", now), 3, now, null);
    const next = applyRating(reviewed, 3, later(-1), "a2");
    expect(next.fsrs).toMatchObject({ reps: 2, lastReview: now.toISOString() });
    expect(new Date(next.fsrs.due).getTime()).toBeGreaterThan(now.getTime());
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

  it("com nota alta marcada como chute, semeia os cartões com Hard", () => {
    const state = seedCards(emptyReviewState(), lesson, "sistemas-distribuidos", 95, now, "chute");
    expect(state.cards["sistemas-distribuidos/03-filas#chave"]!.log[0]?.rating).toBe(2);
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
  const NO_BASE: ReadonlySet<string> = new Set();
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
    expect(dueCards(state, now, NO_BASE)).toEqual(["c/01-a#y", "c/01-a#x", "c/01-a#w"]);
  });

  it("vence por dia local: o que vence hoje à noite entra de manhã, o de amanhã cedo não", () => {
    const morning = new Date(2026, 11, 10, 8);
    const state = stateWithDues({ "c/01-a#x": new Date(2026, 11, 10, 20).toISOString(), "c/01-a#y": new Date(2026, 11, 11, 0).toISOString() });
    expect(dueCards(state, morning, NO_BASE)).toEqual(["c/01-a#x"]);
  });

  it("deixa de fora o cartão com correção pendente", () => {
    const state = stateWithDues({ "c/01-a#x": "2026-11-29T09:00:00.000Z", "c/01-a#y": "2026-11-28T09:00:00.000Z" }, ["c/01-a#y"]);
    expect(dueCards(state, now, NO_BASE)).toEqual(["c/01-a#x"]);
  });

  it("limita a 10 por padrão, mantendo os mais atrasados", () => {
    const dues = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c/01-a#k${String(i).padStart(2, "0")}`, `2026-11-${String(10 + i).padStart(2, "0")}T09:00:00.000Z`]));
    const due = dueCards(stateWithDues(dues), now, NO_BASE);
    expect(due).toHaveLength(10);
    expect(due[0]).toBe("c/01-a#k00");
    expect(dueCards(stateWithDues(dues), now, NO_BASE, 3)).toHaveLength(3);
  });

  describe("aulas-base do próximo passo", () => {
    const at = new Date(2026, 11, 10, 12);
    const local = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    const base = new Set(["c/01-base"]);

    it("vencidos da base vêm primeiro, cada grupo do mais atrasado ao menos", () => {
      const state = stateWithDues({
        "c/02-outro#a": "2026-12-01T09:00:00.000Z",
        "c/01-base#b": "2026-12-05T09:00:00.000Z",
        "c/02-outro#c": "2026-12-08T09:00:00.000Z",
        "c/01-base#d": "2026-12-09T09:00:00.000Z",
      });
      expect(dueCards(state, at, base)).toEqual(["c/01-base#b", "c/01-base#d", "c/02-outro#a", "c/02-outro#c"]);
    });

    it("antecipa cartões da base que vencem em até 2 dias locais, borda incluída, e ignora os de fora", () => {
      const state = stateWithDues({
        "c/01-base#e": local(11, 0),
        "c/01-base#f": local(12, 23),
        "c/01-base#g": local(13, 0),
        "c/02-outro#h": local(11, 0),
      });
      expect(dueCards(state, at, base)).toEqual(["c/01-base#e", "c/01-base#f"]);
    });

    it("antecipa no máximo 3 cartões", () => {
      const state = stateWithDues({
        "c/01-base#a": local(11, 1),
        "c/01-base#b": local(11, 2),
        "c/01-base#c": local(11, 3),
        "c/01-base#d": local(11, 4),
      });
      expect(dueCards(state, at, base)).toEqual(["c/01-base#a", "c/01-base#b", "c/01-base#c"]);
    });

    it("a antecipação cabe no teto de 10", () => {
      const dues: Record<string, string> = {};
      for (let i = 0; i < 9; i++) dues[`c/02-outro#o${i}`] = `2026-12-0${i + 1}T09:00:00.000Z`;
      for (const id of ["a", "b", "c"]) dues[`c/01-base#${id}`] = local(11, 9);
      const result = dueCards(stateWithDues(dues), at, base);
      expect(result).toHaveLength(10);
      expect(result.filter((key) => key.startsWith("c/01-base"))).toEqual(["c/01-base#a"]);
    });

    it("não antecipa o cartão já respondido hoje, só o de outro dia", () => {
      const answered = (day: number, hour: number) => applyRating(newReviewCard("texto", at), 1, new Date(2026, 11, day, hour), "a1");
      const state: ReviewState = { version: 1, cards: { "c/01-base#hoje": answered(10, 0), "c/01-base#ontem": answered(9, 23) } };
      expect(dueCards(state, at, base)).toEqual(["c/01-base#ontem"]);
      const tomorrow = new Date(2026, 11, 11, 8);
      expect(dueCards(state, tomorrow, base)).toEqual(expect.arrayContaining(["c/01-base#hoje", "c/01-base#ontem"]));
    });

    it("com 10 vencidos não antecipa nada", () => {
      const dues: Record<string, string> = { "c/01-base#a": local(11, 9) };
      for (let i = 0; i < 10; i++) dues[`c/02-outro#o${i}`] = `2026-12-0${(i % 9) + 1}T09:00:00.000Z`;
      expect(dueCards(stateWithDues(dues), at, base)).not.toContain("c/01-base#a");
    });

    it("deixa de fora o cartão pendente, vencido ou antecipado", () => {
      const state = stateWithDues(
        { "c/01-base#a": "2026-12-09T09:00:00.000Z", "c/01-base#b": local(11, 9) },
        ["c/01-base#a", "c/01-base#b"],
      );
      expect(dueCards(state, at, base)).toEqual([]);
    });
  });
});

describe("aulas com uma parte para rever", () => {
  const at = new Date(2026, 11, 10, 12);
  const due = (day: number, lastReviewDay?: number) => {
    const card = newReviewCard("texto", at);
    return { ...card, fsrs: { ...card.fsrs, due: new Date(2026, 11, day, 9).toISOString(), lastReview: lastReviewDay === undefined ? null : new Date(2026, 11, lastReviewDay, 9).toISOString() } };
  };
  const pick = (cards: ReviewState["cards"], revisit: string[], limit?: number) => dueCards({ version: 1, cards }, at, new Set(["c/01-base"]), limit, revisit);

  it("o cartão mais próximo da aula vem primeiro, mesmo sem vencer; os outros dela esperam a data", () => {
    const cards = { "c/01-base#a": due(1), "c/02-fragil#longe": due(25), "c/02-fragil#perto": due(20) };
    expect(pick(cards, ["c/02-fragil"])).toEqual(["c/02-fragil#perto", "c/01-base#a"]);
    expect(pick(cards, [])).toEqual(["c/01-base#a"]);
  });

  it("no máximo 3 aulas, as primeiras da lista, dentro do teto do dia", () => {
    const ids = ["02-b", "03-c", "04-d", "05-e"];
    const cards = { "c/01-base#a": due(1), ...Object.fromEntries(ids.map((id) => [`c/${id}#x`, due(20)])) };
    const keys = ids.map((id) => `c/${id}`);
    expect(pick(cards, keys).sort()).toEqual(["c/01-base#a", "c/02-b#x", "c/03-c#x", "c/04-d#x"]);
    expect(pick(cards, keys, 2)).toHaveLength(2);
  });

  it("dois passos da mesma aula pedem um cartão só", () => {
    expect(pick({ "c/02-fragil#a": due(20), "c/02-fragil#b": due(21) }, ["c/02-fragil", "c/02-fragil"])).toEqual(["c/02-fragil#a"]);
  });

  it("cartão já respondido hoje não é cobrado de novo", () => {
    expect(pick({ "c/02-fragil#a": due(20, 10) }, ["c/02-fragil"])).toEqual([]);
    expect(pick({ "c/02-fragil#a": due(20, 9) }, ["c/02-fragil"])).toEqual(["c/02-fragil#a"]);
  });

  it("a próxima revisão passa a ser amanhã, e não o vencimento do cartão", () => {
    const state: ReviewState = { version: 1, cards: { "c/02-fragil#a": due(20, 10), "c/03-c#x": due(22) } };
    expect(nextReviewDay(state, "2026-12-10", true)).toEqual({ date: "2026-12-20", cards: 1 });
    expect(nextReviewDay(state, "2026-12-10", true, ["c/02-fragil"])).toEqual({ date: "2026-12-11", cards: 1 });
  });
});

describe("delayedRecall", () => {
  const card = (...log: [days: number, rating: 1 | 2 | 3 | 4][]) => ({
    ...newReviewCard("texto", now),
    log: log.map(([days, rating]) => ({ at: later(days).toISOString(), rating, assessmentId: null })),
  });
  const state = (cards: ReviewState["cards"]): ReviewState => ({ version: 1, cards });

  it("conta só a resposta dada 7 dias ou mais depois da anterior", () => {
    const review = state({ "c/01-a#um": card([0, 3], [6, 3], [13, 4]), "c/01-a#dois": card([0, 3], [7, 1]) });
    expect(delayedRecall(review, "c", "2026-11-01")).toEqual({ graded: 2, right: 1 });
  });

  it("resposta parcial ou chute certo (Hard) não conta como lembrança", () => {
    expect(delayedRecall(state({ "c/01-a#um": card([0, 3], [8, 2]) }), "c", "2026-11-01")).toEqual({ graded: 1, right: 0 });
  });

  it("ignora a primeira resposta, outro curso e o que veio antes da janela", () => {
    const review = state({ "c/01-a#um": card([30, 4]), "c-2/01-a#um": card([0, 3], [9, 4]), "c/02-b#um": card([0, 3], [9, 4]) });
    expect(delayedRecall(review, "c", toLocalDate(later(10)))).toEqual({ graded: 0, right: 0 });
    expect(delayedRecall(review, "c", toLocalDate(later(9)))).toEqual({ graded: 1, right: 1 });
  });
});

describe("nextReviewDay", () => {
  const today = toLocalDate(now);
  const card = (dueAt: Date, pending: string | null = null) => ({ ...newReviewCard("texto", dueAt), pendingAssessmentId: pending });

  it("sem cartões não há próxima revisão", () => {
    expect(nextReviewDay(emptyReviewState(), today, true)).toBeNull();
  });

  it("cartão novo vence hoje, mas com a sessão de hoje montada fica para amanhã", () => {
    const state: ReviewState = { version: 1, cards: { "c/a#1": card(now), "c/a#2": card(now) } };
    expect(nextReviewDay(state, today, false)).toEqual({ date: today, cards: 2 });
    expect(nextReviewDay(state, today, true)).toEqual({ date: addDays(today, 1), cards: 2 });
  });

  it("usa o vencimento mais cedo e conta só os cartões que vencem até esse dia", () => {
    const state: ReviewState = { version: 1, cards: { "c/a#1": card(later(5)), "c/a#2": card(later(3)), "c/a#3": card(later(3)) } };
    expect(nextReviewDay(state, today, true)).toEqual({ date: toLocalDate(later(3)), cards: 2 });
  });

  it("não anuncia mais cartões do que a sessão de um dia leva", () => {
    const cards = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c/a#${i}`, card(now)]));
    expect(nextReviewDay({ version: 1, cards }, today, false)).toEqual({ date: today, cards: 10 });
  });

  it("ignora cartões com correção pendente", () => {
    const state: ReviewState = { version: 1, cards: { "c/a#1": card(now, "av-1"), "c/a#2": card(later(4)) } };
    expect(nextReviewDay(state, today, true)).toEqual({ date: toLocalDate(later(4)), cards: 1 });
    expect(nextReviewDay({ version: 1, cards: { "c/a#1": card(now, "av-1") } }, today, true)).toBeNull();
  });
});
