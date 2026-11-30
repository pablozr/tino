import { describe, expect, it } from "vitest";
import { formatLongDate, formatMinutes, sessionTitle } from "./format.ts";

describe("format", () => {
  it("escreve a data por extenso com inicial maiúscula", () => {
    expect(formatLongDate(new Date(2026, 10, 30))).toBe("Segunda, 30 de novembro");
    expect(formatLongDate(new Date(2026, 11, 5))).toBe("Sábado, 5 de dezembro");
  });

  it("escreve minutos e o título da sessão", () => {
    expect(formatMinutes(15)).toBe("15 min");
    expect(sessionTitle(25)).toBe("Sessão de 25 minutos");
  });
});
