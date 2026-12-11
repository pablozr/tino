import { describe, expect, it } from "vitest";
import { emptyMessage, formatLongDate, formatMinutes, sessionCount, sessionTitle } from "./format.ts";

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

  it("escolhe o texto do dia vazio", () => {
    expect(emptyMessage(true, false)).toBe("O orientador ainda não te conhece.");
    expect(emptyMessage(false, true)).toBe("Nada pendente hoje. Peça a próxima aula ao orientador.");
    expect(emptyMessage(false, false)).toBe("Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.");
  });
});
