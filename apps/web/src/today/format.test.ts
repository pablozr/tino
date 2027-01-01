import { describe, expect, it } from "vitest";
import { formatLongDate, formatMinutes, nextReviewText, sessionCount } from "./format.ts";

describe("format", () => {
  it("escreve a data por extenso com inicial maiúscula", () => {
    expect(formatLongDate(new Date(2026, 10, 30), "pt")).toBe("Segunda, 30 de novembro");
    expect(formatLongDate(new Date(2026, 11, 5), "pt")).toBe("Sábado, 5 de dezembro");
  });

  it("escreve os minutos", () => {
    expect(formatMinutes(15)).toBe("15 min");
  });

  it("conta sessões no singular e no plural", () => {
    expect(sessionCount(0, "pt")).toBe("0 sessões");
    expect(sessionCount(1, "pt")).toBe("1 sessão");
    expect(sessionCount(8, "pt")).toBe("8 sessões");
  });

  it("diz quando é a próxima revisão: hoje, amanhã ou o dia por extenso", () => {
    const now = new Date(2026, 11, 11, 10, 0, 0);
    expect(nextReviewText({ date: "2026-12-11", cards: 1 }, now, "pt")).toBe("Próxima revisão: hoje, com 1 cartão.");
    expect(nextReviewText({ date: "2026-12-12", cards: 3 }, now, "pt")).toBe("Próxima revisão: amanhã, com 3 cartões.");
    expect(nextReviewText({ date: "2026-12-17", cards: 2 }, now, "pt")).toBe("Próxima revisão: quinta, 17 de dezembro, com 2 cartões.");
  });
});

describe("em inglês", () => {
  it("escreve datas e contagens no singular e no plural", () => {
    expect(formatLongDate(new Date(2026, 10, 30), "en")).toBe("Monday, November 30");
    expect(sessionCount(1, "en")).toBe("1 session");
    expect(sessionCount(8, "en")).toBe("8 sessions");
  });

  it("diz quando é a próxima revisão, com a maiúscula do dia da semana", () => {
    const now = new Date(2026, 11, 11, 10, 0, 0);
    expect(nextReviewText({ date: "2026-12-11", cards: 1 }, now, "en")).toBe("Next review: today, with 1 card.");
    expect(nextReviewText({ date: "2026-12-12", cards: 3 }, now, "en")).toBe("Next review: tomorrow, with 3 cards.");
    expect(nextReviewText({ date: "2026-12-17", cards: 2 }, now, "en")).toBe("Next review: Thursday, December 17, with 2 cards.");
  });
});
