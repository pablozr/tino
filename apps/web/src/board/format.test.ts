import { describe, expect, it } from "vitest";
import { cardHint, idleLabel, savedAge, savedHint } from "./format.ts";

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

describe("savedAge", () => {
  const now = new Date(2026, 10, 30, 12);
  it("descreve as quatro faixas", () => {
    expect(savedAge(new Date(2026, 10, 30, 11, 30).toISOString(), now)).toBe("guardado agora");
    expect(savedAge(new Date(2026, 10, 30, 8).toISOString(), now)).toBe("guardado hoje");
    expect(savedAge(new Date(2026, 10, 29, 20).toISOString(), now)).toBe("guardado ontem");
    expect(savedAge(new Date(2026, 10, 27, 9).toISOString(), now)).toBe("guardado há 3 dias");
  });
});

describe("savedHint", () => {
  const now = new Date(2026, 10, 30, 12);
  const savedAt = new Date(2026, 10, 27, 9).toISOString();
  const link = { ...card, kind: "saved" as const, saved: { id: "x", kind: "link" as const, url: "https://www.youtube.com/watch?v=x", savedAt } };
  it("na faixa Sem assunto diz a origem; nas de curso só a idade", () => {
    expect(savedHint(link, now, true)).toBe("youtube.com · guardado há 3 dias");
    expect(savedHint({ ...link, saved: { ...link.saved, kind: "note", url: null } }, now, true)).toBe("nota · guardado há 3 dias");
    expect(savedHint(link, now, false)).toBe("guardado há 3 dias");
  });
});
