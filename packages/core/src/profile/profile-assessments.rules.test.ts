import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import {
  assessmentsSectionOf,
  conceptLevel,
  conceptStats,
  renderAssessmentsSection,
  replaceAssessmentsSection,
  stripAssessmentsSection,
} from "./profile-assessments.rules.ts";
import { applyRating, cardRetention, emptyReviewState, newReviewCard } from "../review/review.rules.ts";
import type { ReviewState } from "../review/review.types.ts";

function assessment(lessonId: string, score: number | null, status: "corrigida" | "pendente" = "corrigida"): Assessment {
  return {
    id: `c/${lessonId}#exercise@${score}-${status}`,
    item: { target: "exercise", courseId: "c", lessonId },
    answer: { text: "x" },
    answeredAt: "2026-11-30T10:00:00-03:00",
    elapsedMs: null,
    status,
    score,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  };
}

const lessons = new Map<string, Pick<Lesson, "title" | "concepts">>([
  ["c/01-filas", { title: "Filas", concepts: ["fila", "idempotencia"] }],
  ["c/02-locks", { title: "Locks distribuídos" }],
]);

const T0 = new Date("2026-12-01T12:00:00.000Z");
const at = (days: number) => new Date(T0.getTime() + days * 24 * 60 * 60 * 1000);
const noCards = emptyReviewState();

function cardsOf(...cards: [lessonId: string, cardId: string, rating: 1 | 3][]): ReviewState {
  return {
    version: 1,
    cards: Object.fromEntries(cards.map(([lessonId, cardId, rating]) => [`c/${lessonId}#${cardId}`, applyRating(newReviewCard("texto", T0), rating, T0, null)])),
  };
}

describe("cardRetention", () => {
  const good = applyRating(newReviewCard("texto", T0), 3, T0, null).fsrs;

  it("cartão novo não tem retenção", () => {
    expect(cardRetention(newReviewCard("texto", T0).fsrs, T0)).toBeNull();
  });

  it("fica em 1 no dia da revisão e cai depois", () => {
    expect(cardRetention(good, T0)).toBe(1);
    expect(cardRetention(good, new Date(T0.getTime() + 20 * 60 * 60 * 1000))).toBe(1);
    expect(cardRetention(good, new Date(T0.getTime() + 30 * 60 * 60 * 1000))).toBeCloseTo(0.9468, 3);
    expect(cardRetention(good, at(2))).toBeCloseTo(0.9095, 3);
  });
});

describe("conceptStats", () => {
  it("conta a nota para todos os conceitos da aula e usa o título quando não há concepts", () => {
    const stats = conceptStats([assessment("01-filas", 90), assessment("01-filas", 70), assessment("02-locks", 40)], lessons, noCards, T0);
    expect(stats).toEqual([
      { concept: "fila", average: 80, count: 2, retention: null, mastery: 80 },
      { concept: "idempotencia", average: 80, count: 2, retention: null, mastery: 80 },
      { concept: "Locks distribuídos", average: 40, count: 1, retention: null, mastery: 40 },
    ]);
  });

  it("ignora pendentes e aulas desconhecidas", () => {
    expect(conceptStats([assessment("01-filas", null, "pendente"), assessment("09-nada", 10)], lessons, noCards, T0)).toEqual([]);
  });

  it("cartão de aula sem avaliação não cria conceito", () => {
    expect(conceptStats([], lessons, cardsOf(["01-filas", "check", 3]), T0)).toEqual([]);
  });

  const twoGood = [assessment("01-filas", 90), assessment("01-filas", 90)];
  const masteryOf = (state: ReviewState, now: Date) => conceptStats(twoGood, lessons, state, now).find((s) => s.concept === "fila")!.mastery;

  it("o domínio cai com o tempo depois de um Good", () => {
    const good = cardsOf(["01-filas", "check", 3]);
    expect([at(2), at(3), at(10), at(30)].map((now) => masteryOf(good, now))).toEqual([90, 88, 77, 67]);
  });

  it("o domínio cai mais depois de um Again", () => {
    const again = cardsOf(["01-filas", "check", 1]);
    expect([at(2), at(3), at(10), at(30)].map((now) => masteryOf(again, now))).toEqual([70, 66, 55, 47]);
  });

  it("a retenção é a média dos cartões do conceito", () => {
    const mixed = cardsOf(["01-filas", "a", 3], ["01-filas", "b", 1]);
    expect([at(2), at(3), at(10), at(30)].map((now) => masteryOf(mixed, now))).toEqual([80, 77, 66, 57]);
    const [firm] = conceptStats(twoGood, lessons, mixed, at(2));
    const [moving] = conceptStats(twoGood, lessons, mixed, at(3));
    expect(conceptLevel(firm!)).toBe("firme");
    expect(conceptLevel(moving!)).toBe("andamento");
  });
});

describe("renderAssessmentsSection", () => {
  it("firme exige domínio 80 e duas avaliações; frágil é domínio abaixo de 60; ordena por domínio", () => {
    const section = renderAssessmentsSection([
      { concept: "fila", average: 85, count: 2, retention: null, mastery: 85 },
      { concept: "dedup", average: 95, count: 2, retention: 0.95, mastery: 95 },
      { concept: "cache", average: 95, count: 1, retention: null, mastery: 95 },
      { concept: "locks", average: 40, count: 1, retention: null, mastery: 40 },
      { concept: "retry", average: 70, count: 3, retention: null, mastery: 70 },
    ]);
    expect(section).toContain("### Firmes\n- dedup — domínio 95 (média 95, 2 avaliações)\n- fila — domínio 85 (média 85, 2 avaliações)");
    expect(section).toContain("### Frágeis\n- locks — domínio 40 (média 40, 1 avaliação)");
    expect(section).not.toContain("cache");
    expect(section).not.toContain("retry");
    expect(section.startsWith("<!-- tino:avaliacoes:inicio -->\n## Avaliações")).toBe(true);
    expect(section.endsWith("<!-- tino:avaliacoes:fim -->")).toBe(true);
  });

  it("não escreve nada quando não há conceito firme nem frágil", () => {
    expect(renderAssessmentsSection([{ concept: "retry", average: 70, count: 3, retention: null, mastery: 70 }])).toBe("");
  });
});

describe("seção no corpo do perfil", () => {
  const section = renderAssessmentsSection([{ concept: "locks", average: 40, count: 1, retention: null, mastery: 40 }]);

  it("anexa no fim e a substituição é idempotente", () => {
    const once = replaceAssessmentsSection("Dev backend.", section);
    expect(once).toBe(`Dev backend.\n\n${section}`);
    expect(replaceAssessmentsSection(once, section)).toBe(once);
  });

  it("substitui no lugar, preservando o texto antes e depois", () => {
    const body = `Antes.\n\n${section}\n\n## Depois\nTexto.`;
    const next = renderAssessmentsSection([{ concept: "fila", average: 30, count: 2, retention: null, mastery: 30 }]);
    const replaced = replaceAssessmentsSection(body, next);
    expect(replaced).toBe(`Antes.\n\n${next}\n\n## Depois\nTexto.`);
    expect(replaced).not.toContain("locks");
  });

  it("seção vazia remove o bloco", () => {
    expect(replaceAssessmentsSection(`Antes.\n\n${section}`, "")).toBe("Antes.");
    expect(replaceAssessmentsSection("Antes.", "")).toBe("Antes.");
  });

  it("extrai e retira a seção", () => {
    const body = `Antes.\n\n${section}\n\nDepois.`;
    expect(assessmentsSectionOf(body)).toBe(section);
    expect(assessmentsSectionOf("Antes.")).toBe("");
    expect(stripAssessmentsSection(body)).toBe("Antes.\n\nDepois.");
  });
});
