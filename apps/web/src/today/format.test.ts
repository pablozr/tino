import { describe, expect, it } from "vitest";
import { emptyMessage, formatLongDate, formatMinutes, nextReviewText, reviewOnlySummary, sessionCount, sessionTitle } from "./format.ts";

describe("format", () => {
  it("escreve a data por extenso com inicial maiúscula", () => {
    expect(formatLongDate(new Date(2026, 10, 30))).toBe("Segunda, 30 de novembro");
    expect(formatLongDate(new Date(2026, 11, 5))).toBe("Sábado, 5 de dezembro");
  });

  it("escreve minutos e o título da sessão", () => {
    expect(formatMinutes(15)).toBe("15 min");
    expect(sessionTitle(25)).toBe("Sessão de 25 minutos");
    expect(sessionTitle(1)).toBe("Sessão de 1 minuto");
  });

  it("conta sessões no singular e no plural", () => {
    expect(sessionCount(0)).toBe("0 sessões");
    expect(sessionCount(1)).toBe("1 sessão");
    expect(sessionCount(8)).toBe("8 sessões");
  });

  it("descreve o dia só de revisão no singular e no plural", () => {
    expect(reviewOnlySummary(1, 1)).toBe("Nenhuma aula nova hoje. Revise 1 cartão em 1 minuto para firmar o que já estudou.");
    expect(reviewOnlySummary(3, 5)).toBe("Nenhuma aula nova hoje. Revise 3 cartões em 5 minutos para firmar o que já estudou.");
  });

  it("escolhe o texto do dia vazio", () => {
    expect(emptyMessage(true, false)).toBe(
      "O orientador ainda não te conhece. Seu primeiro estudo nasce na conversa: conte o assunto e quanto tempo por dia você tem para estudar.",
    );
    expect(emptyMessage(false, true)).toBe("Nada pendente hoje. Peça a próxima aula ao orientador.");
    expect(emptyMessage(false, false)).toBe("Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.");
  });

  it("diz quando é a próxima revisão: hoje, amanhã ou o dia por extenso", () => {
    const now = new Date(2026, 11, 11, 10, 0, 0);
    expect(nextReviewText({ date: "2026-12-11", cards: 1 }, now)).toBe("Próxima revisão: hoje, com 1 cartão.");
    expect(nextReviewText({ date: "2026-12-12", cards: 3 }, now)).toBe("Próxima revisão: amanhã, com 3 cartões.");
    expect(nextReviewText({ date: "2026-12-17", cards: 2 }, now)).toBe("Próxima revisão: quinta, 17 de dezembro, com 2 cartões.");
  });
});
