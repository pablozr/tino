import { describe, expect, it } from "vitest";
import { cardHint, idleLabel, savedAge, savedHint } from "./format.ts";

const card = { id: "a", kind: "lesson" as const, title: "T", minutes: 12, lessonRef: null, scheduledFor: null, completedAt: null, result: null, saved: null };

describe("cardHint", () => {
  it("descreve cada coluna", () => {
    expect(cardHint(card, "todo", "pt")).toBe("pronta · 12 min");
    expect(cardHint(card, "week", "pt")).toBe("hoje · 12 min");
    expect(cardHint({ ...card, completedAt: "2026-11-30T12:00:00.000Z" }, "done", "pt")).toBe("concluída 30 nov");
    expect(cardHint({ ...card, completedAt: "2026-11-30T12:00:00.000Z", result: { right: 4, total: 5, backToReview: false } }, "done", "pt")).toBe("acertou 4 de 5");
    expect(cardHint({ ...card, result: { right: 2, total: 5, backToReview: true } }, "done", "pt")).toBe("acertou 2 de 5 · voltou para revisão");
    expect(cardHint({ ...card, kind: "planned", minutes: null }, "todo", "pt")).toBe("planejada");
    expect(cardHint({ ...card, minutes: null }, "todo", "pt")).toBe("pronta");
  });
});

describe("idleLabel", () => {
  it("só aparece a partir de 3 dias", () => {
    expect(idleLabel(2, "pt")).toBeNull();
    expect(idleLabel(null, "pt")).toBeNull();
    expect(idleLabel(5, "pt")).toBe("parado há 5 dias");
  });
});

describe("savedAge", () => {
  const now = new Date(2026, 10, 30, 12);
  it("descreve as quatro faixas", () => {
    expect(savedAge(new Date(2026, 10, 30, 11, 30).toISOString(), now, "pt")).toBe("guardado agora");
    expect(savedAge(new Date(2026, 10, 30, 8).toISOString(), now, "pt")).toBe("guardado hoje");
    expect(savedAge(new Date(2026, 10, 29, 20).toISOString(), now, "pt")).toBe("guardado ontem");
    expect(savedAge(new Date(2026, 10, 27, 9).toISOString(), now, "pt")).toBe("guardado há 3 dias");
  });
});

describe("savedHint", () => {
  const now = new Date(2026, 10, 30, 12);
  const savedAt = new Date(2026, 10, 27, 9).toISOString();
  const link = { ...card, kind: "saved" as const, saved: { id: "x", kind: "link" as const, url: "https://www.youtube.com/watch?v=x", savedAt } };
  it("na faixa Sem assunto diz a origem; nas de curso só a idade", () => {
    expect(savedHint(link, now, true, "pt")).toBe("youtube.com · guardado há 3 dias");
    expect(savedHint({ ...link, saved: { ...link.saved, kind: "note", url: null } }, now, true, "pt")).toBe("nota · guardado há 3 dias");
    expect(savedHint(link, now, false, "pt")).toBe("guardado há 3 dias");
  });
});

describe("em inglês", () => {
  const now = new Date(2026, 10, 30, 12);

  it("descreve cada coluna", () => {
    expect(cardHint(card, "todo", "en")).toBe("ready · 12 min");
    expect(cardHint(card, "week", "en")).toBe("today · 12 min");
    expect(cardHint({ ...card, completedAt: "2026-11-30T12:00:00.000Z" }, "done", "en")).toBe("completed Nov 30");
    expect(cardHint(card, "done", "en")).toBe("completed");
    expect(cardHint({ ...card, result: { right: 2, total: 5, backToReview: true } }, "done", "en")).toBe("2 of 5 correct · back in review");
    expect(cardHint({ ...card, kind: "planned", minutes: null }, "todo", "en")).toBe("planned");
    expect(idleLabel(5, "en")).toBe("idle for 5 days");
  });

  it("descreve a idade e a origem do que foi guardado", () => {
    expect(savedAge(new Date(2026, 10, 30, 11, 30).toISOString(), now, "en")).toBe("saved just now");
    expect(savedAge(new Date(2026, 10, 30, 8).toISOString(), now, "en")).toBe("saved today");
    expect(savedAge(new Date(2026, 10, 29, 20).toISOString(), now, "en")).toBe("saved yesterday");
    const saved = { id: "x", kind: "note" as const, url: null, savedAt: new Date(2026, 10, 27, 9).toISOString() };
    expect(savedHint({ ...card, kind: "saved", saved }, now, true, "en")).toBe("note · saved 3 days ago");
  });
});
