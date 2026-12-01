import { describe, expect, it } from "vitest";
import { cardHint, idleLabel } from "./format.ts";

const card = { id: "a", kind: "lesson" as const, title: "T", minutes: 12, lessonRef: null, scheduledFor: null, completedAt: null, result: null, saved: null };

describe("cardHint", () => {
  it("descreve cada coluna", () => {
    expect(cardHint(card, "todo")).toBe("12 min");
    expect(cardHint(card, "week")).toBe("hoje · 12 min");
    expect(cardHint({ ...card, completedAt: "2026-11-30T12:00:00.000Z" }, "done")).toBe("concluída 30 nov");
    expect(cardHint({ ...card, completedAt: "2026-11-30T12:00:00.000Z", result: { right: 4, total: 5, backToReview: false } }, "done")).toBe("acertou 4 de 5");
    expect(cardHint({ ...card, result: { right: 2, total: 5, backToReview: true } }, "done")).toBe("acertou 2 de 5 · voltou para revisão");
    expect(cardHint({ ...card, kind: "planned", minutes: null }, "todo")).toBe("ainda não escrita");
    expect(cardHint({ ...card, minutes: null }, "todo")).toBeNull();
  });
});

describe("idleLabel", () => {
  it("só aparece a partir de 3 dias", () => {
    expect(idleLabel(2)).toBeNull();
    expect(idleLabel(null)).toBeNull();
    expect(idleLabel(5)).toBe("parado há 5 dias");
  });
});
