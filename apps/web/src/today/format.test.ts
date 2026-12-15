import { describe, expect, it } from "vitest";
import { emptyMessage, formatLongDate, formatMinutes, nextReviewText, reviewOnlySummary, sessionCount, sessionTitle } from "./format.ts";

describe("format", () => {
  it("escreve a data por extenso com inicial maiúscula", () => {
    expect(formatLongDate(new Date(2026, 10, 30), "pt")).toBe("Segunda, 30 de novembro");
    expect(formatLongDate(new Date(2026, 11, 5), "pt")).toBe("Sábado, 5 de dezembro");
  });

  it("escreve minutos e o título da sessão", () => {
    expect(formatMinutes(15)).toBe("15 min");
    expect(sessionTitle(25, "pt")).toBe("Sessão de 25 minutos");
    expect(sessionTitle(1, "pt")).toBe("Sessão de 1 minuto");
  });

  it("conta sessões no singular e no plural", () => {
    expect(sessionCount(0, "pt")).toBe("0 sessões");
    expect(sessionCount(1, "pt")).toBe("1 sessão");
    expect(sessionCount(8, "pt")).toBe("8 sessões");
  });

  it("descreve o dia só de revisão no singular e no plural", () => {
    expect(reviewOnlySummary(1, 1, "pt")).toBe("Nenhuma aula nova hoje. Revise 1 cartão em 1 minuto para firmar o que já estudou.");
    expect(reviewOnlySummary(3, 5, "pt")).toBe("Nenhuma aula nova hoje. Revise 3 cartões em 5 minutos para firmar o que já estudou.");
  });

  it("escolhe o texto do dia vazio", () => {
    expect(emptyMessage(true, false, "pt")).toBe(
      "O orientador ainda não te conhece. Seu primeiro estudo nasce na conversa: conte o assunto e quanto tempo por dia você tem para estudar.",
    );
    expect(emptyMessage(false, true, "pt")).toBe("Nada pendente hoje. Peça a próxima aula ao orientador.");
    expect(emptyMessage(false, false, "pt")).toBe("Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.");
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
    expect(sessionTitle(1, "en")).toBe("1-minute session");
    expect(sessionTitle(25, "en")).toBe("25-minute session");
    expect(sessionCount(1, "en")).toBe("1 session");
    expect(sessionCount(8, "en")).toBe("8 sessions");
    expect(reviewOnlySummary(1, 5, "en")).toBe("No new lesson today. Review 1 card in 5 minutes to reinforce what you have already studied.");
  });

  it("escolhe o texto do dia vazio", () => {
    expect(emptyMessage(true, false, "en")).toContain("The tutor doesn't know you yet.");
    expect(emptyMessage(false, true, "en")).toBe("Nothing left for today. Ask the tutor for the next lesson.");
    expect(emptyMessage(false, false, "en")).toBe("No lessons written yet. Tell the tutor what you want to study.");
  });

  it("diz quando é a próxima revisão, com a maiúscula do dia da semana", () => {
    const now = new Date(2026, 11, 11, 10, 0, 0);
    expect(nextReviewText({ date: "2026-12-11", cards: 1 }, now, "en")).toBe("Next review: today, with 1 card.");
    expect(nextReviewText({ date: "2026-12-12", cards: 3 }, now, "en")).toBe("Next review: tomorrow, with 3 cards.");
    expect(nextReviewText({ date: "2026-12-17", cards: 2 }, now, "en")).toBe("Next review: Thursday, December 17, with 2 cards.");
  });
});
