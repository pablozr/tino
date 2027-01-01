import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Confidence } from "../calibration/calibration.types.ts";
import { sampleCards, sampleLesson } from "../lesson/lesson.test-data.ts";
import { newReviewCard } from "../review/review.rules.ts";
import type { ReviewCard } from "../review/review.types.ts";
import { lessonEvidence } from "./lesson-evidence.rules.ts";

const ref = { courseId: "c", lessonId: "03-filas" };
const lesson = sampleLesson({ cards: sampleCards() });
/** Dia 1 = 1º de dezembro, hora local. */
const day = (n: number, hour = 12) => new Date(2026, 11, n, hour);

type Given = { score?: number | null; confidence?: Confidence; hour?: number };

function answer(cardId: string | null, n: number, { score = 100, confidence = "certeza", hour = 12 }: Given = {}): Assessment {
  const at = day(n, hour).toISOString();
  return {
    id: `${cardId ?? "exercise"}@${at}`,
    item: cardId === null ? { target: "exercise", ...ref } : { target: "card", ...ref, cardId },
    answer: { text: "resposta", confidence },
    answeredAt: at,
    elapsedMs: null,
    status: score === null ? "pendente" : "corrigida",
    score,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  };
}

const seed = (n: number): ReviewCard["log"][number] => ({ at: day(n).toISOString(), rating: 3, assessmentId: null });
const logged = (a: Assessment): ReviewCard["log"][number] => ({ at: a.answeredAt, rating: 3, assessmentId: a.id });

function card(dueDay: number, log: ReviewCard["log"], pendingAssessmentId: string | null = null): ReviewCard {
  const fresh = newReviewCard("texto", day(dueDay));
  return { ...fresh, log, pendingAssessmentId };
}

/** Aula com o cartão "chave" criado no dia 1 pela nota do exercício e respondido na ordem dada. */
function evidence(today: number, cardAnswers: Assessment[], options: { exercise?: Assessment; due?: number; seeded?: boolean } = {}) {
  const log = [...(options.seeded === false ? [] : [seed(1)]), ...cardAnswers.filter((a) => a.score !== null).map(logged)];
  return lessonEvidence({
    ref,
    lesson,
    assessments: [...(options.exercise ? [options.exercise] : []), ...cardAnswers],
    reviewState: { version: 1, cards: { "c/03-filas#chave": card(options.due ?? 90, log) } },
    now: day(today, 18),
  });
}

const reasons = (e: ReturnType<typeof lessonEvidence>) => e.answers.map((a) => a.reason);

describe("lessonEvidence", () => {
  it("sem resposta é sem prova, mesmo com a nota do exercício copiada para o cartão", () => {
    const e = evidence(20, []);
    expect(e.state).toBe("none");
    expect(e.answers).toEqual([]);
    expect(e.proof).toEqual({ days: { have: 0, need: 2, missing: 2 }, spaced: { have: 0, need: 1, missing: 1, minDays: 7 } });
  });

  it("aula e cartão sem histórico nenhum são sem prova", () => {
    const empty = { ref, lesson, assessments: [], now: day(5) };
    expect(lessonEvidence({ ...empty, reviewState: { version: 1, cards: {} } }).state).toBe("none");
    expect(lessonEvidence({ ...empty, reviewState: { version: 1, cards: { "c/03-filas#chave": card(1, []) } } })).toMatchObject({ state: "none", cards: { total: 3, due: 1 } });
  });

  it("acertos em 2 dias, um deles 7 dias depois do contato anterior, é provado", () => {
    const e = evidence(10, [answer("chave", 8)], { exercise: answer(null, 1) });
    expect(e.state).toBe("proven");
    expect(e.proof).toEqual({ days: { have: 2, need: 2, missing: 0 }, spaced: { have: 1, need: 1, missing: 0, minDays: 7 } });
    expect(e.answers).toEqual([
      { at: day(1).toISOString(), source: "exercise", cardId: null, result: "right", confidence: "certeza", daysSincePrevious: null, counted: true, reason: null },
      { at: day(8).toISOString(), source: "card", cardId: "chave", result: "right", confidence: "certeza", daysSincePrevious: 7, counted: true, reason: null },
    ]);
  });

  it("2 dias com intervalo de 6 dias é prova incompleta", () => {
    const e = evidence(10, [answer("chave", 7)], { exercise: answer(null, 1) });
    expect(e.state).toBe("incomplete");
    expect(e.proof).toMatchObject({ days: { missing: 0 }, spaced: { have: 0, missing: 1 } });
  });

  it("um acerto só depois de 7 dias é prova incompleta", () => {
    const e = evidence(10, [answer("chave", 9)]);
    expect(e.state).toBe("incomplete");
    expect(e.proof).toMatchObject({ days: { have: 1, missing: 1 }, spaced: { missing: 0 } });
  });

  it("duas respostas no mesmo dia contam um dia só", () => {
    const e = evidence(10, [answer("chave", 9), answer("chave", 9, { hour: 15 })]);
    expect(e.state).toBe("incomplete");
    expect(e.proof.days.have).toBe(1);
    expect(reasons(e)).toEqual([null, "same_day"]);
  });

  it("parcial e chute não contam", () => {
    const e = evidence(30, [answer("chave", 9, { score: 79 }), answer("chave", 18, { confidence: "chute" })], { exercise: answer(null, 1) });
    expect(e.state).toBe("incomplete");
    expect(e.proof).toMatchObject({ days: { have: 1 }, spaced: { have: 0 } });
    expect(reasons(e)).toEqual([null, "partial", "guess"]);
  });

  it("erro na resposta mais recente é errou na última, mesmo depois de provado", () => {
    const e = evidence(20, [answer("chave", 8), answer("chave", 18, { score: 0 })], { exercise: answer(null, 1) });
    expect(e.state).toBe("wrong_last");
    expect(e.proof).toMatchObject({ days: { have: 0 }, spaced: { have: 0 } });
    expect(reasons(e)).toEqual(["before_last_error", "before_last_error", "wrong"]);
  });

  it("erro recomeça a conta, e o intervalo volta a valer a partir dele", () => {
    const before = [answer("chave", 8), answer("chave", 9, { score: 0 }), answer("chave", 13)];
    const e = evidence(13, before, { exercise: answer(null, 1) });
    expect(e.state).toBe("incomplete");
    expect(e.proof).toMatchObject({ days: { have: 1 }, spaced: { have: 0 } });
    expect(evidence(27, [...before, answer("chave", 27)], { exercise: answer(null, 1) }).state).toBe("proven");
  });

  it("cartão vencido tira do provado, e não muda quem ainda não provou", () => {
    expect(evidence(10, [answer("chave", 8)], { exercise: answer(null, 1), due: 10 })).toMatchObject({ state: "review_due", cards: { due: 1 } });
    expect(evidence(10, [answer("chave", 7)], { exercise: answer(null, 1), due: 10 }).state).toBe("incomplete");
  });

  it("resposta à espera da correção aparece, não conta e não apaga o erro anterior", () => {
    expect(evidence(10, [answer("chave", 9, { score: null })])).toMatchObject({ state: "incomplete", answers: [{ result: "pending", counted: false, reason: "pending" }] });
    expect(evidence(10, [answer("chave", 8, { score: 0 }), answer("chave", 9, { score: null })]).state).toBe("wrong_last");
  });

  it("cartão à espera da correção não entra nos que dá para revisar agora", () => {
    const pending = answer("chave", 9, { score: null });
    const reviewState = { version: 1 as const, cards: { "c/03-filas#chave": card(9, [seed(1)], pending.id), "c/03-filas#estado": card(20, []) } };
    expect(lessonEvidence({ ref, lesson, assessments: [pending], reviewState, now: day(10) }).cards).toEqual({ total: 3, due: 0, waiting: 1, nextReviewAt: day(20).toISOString() });
  });

  it("sem a avaliação, vale o resultado do histórico do cartão", () => {
    const log = [seed(1), { at: day(8).toISOString(), rating: 3, assessmentId: "x" }, { at: day(9).toISOString(), rating: 1, assessmentId: "y" }];
    const e = lessonEvidence({ ref, lesson, assessments: [], reviewState: { version: 1, cards: { "c/03-filas#chave": card(90, log) } }, now: day(10) });
    expect(e.state).toBe("wrong_last");
    expect(e.answers.map((a) => a.result)).toEqual(["right", "wrong"]);
  });

  it("avaliação fora do histórico do cartão entra na data dela", () => {
    const old = answer("chave", 2, { score: 0 });
    const recent = answer("chave", 12);
    const reviewState = { version: 1 as const, cards: { "c/03-filas#chave": card(90, [logged(recent)]) } };
    const e = lessonEvidence({ ref, lesson, assessments: [old, recent], reviewState, now: day(13) });
    expect(e.state).toBe("incomplete");
    expect(e.answers.map((a) => a.daysSincePrevious)).toEqual([null, 10]);
  });

  it("acerto em cartão que saiu da aula não conta nem vence, mas o erro nele recomeça", () => {
    const gone = (score: number) => {
      const a = answer("antigo", 9, { score });
      return lessonEvidence({ ref, lesson, assessments: [answer(null, 1), a], reviewState: { version: 1, cards: { "c/03-filas#antigo": card(9, [seed(1), logged(a)]) } }, now: day(10) });
    };
    expect(gone(100)).toMatchObject({ state: "incomplete", cards: { due: 0 }, answers: [{ counted: true }, { counted: false, reason: "card_removed" }] });
    expect(gone(0).state).toBe("wrong_last");
  });

  it("aula sem arquivo não fica provada", () => {
    const right = answer("chave", 9);
    const reviewState = { version: 1 as const, cards: { "c/03-filas#chave": card(90, [seed(1), logged(right)]) } };
    expect(lessonEvidence({ ref, lesson: null, assessments: [answer(null, 1), right], reviewState, now: day(10) }).state).toBe("incomplete");
  });

  it("ignora respostas de outra aula e de outro curso", () => {
    const other = answer("chave", 9);
    other.item = { ...other.item, courseId: "outro" };
    const reviewState = { version: 1 as const, cards: { "outro/03-filas#chave": card(1, [seed(1), logged(other)]) } };
    expect(lessonEvidence({ ref, lesson, assessments: [other], reviewState, now: day(10) })).toMatchObject({ state: "none", cards: { due: 0 } });
  });

  describe("relógio voltado", () => {
    it("resposta com data no futuro não conta, nem serve de contato anterior", () => {
      const e = evidence(12, [answer("chave", 40), answer("chave", 10)], { exercise: answer(null, 1) });
      expect(e.state).toBe("incomplete");
      expect(reasons(e)).toEqual([null, "clock", null]);
      expect(e.answers[2]?.daysSincePrevious).toBeNull();
    });

    it("erro gravado depois, com data anterior, continua sendo o último", () => {
      const e = evidence(20, [answer("chave", 12), answer("chave", 9, { score: 0 })], { exercise: answer(null, 1) });
      expect(e.state).toBe("wrong_last");
      expect(e.proof.days.have).toBe(0);
    });

    it("datas fora de ordem no mesmo cartão não contam nem dão intervalo", () => {
      const answers = [answer("chave", 12), answer("chave", 3), answer("chave", 13)];
      const e = evidence(20, answers, { exercise: answer(null, 1) });
      expect(e.state).toBe("incomplete");
      expect(reasons(e)).toEqual([null, "clock", "clock", null]);
      expect(evidence(20, [...answers, answer("chave", 20)], { exercise: answer(null, 1) }).state).toBe("proven");
    });
  });
});
