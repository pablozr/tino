import { describe, expect, it } from "vitest";
import { formatMessageTime } from "./message-time.ts";

const now = new Date(2026, 10, 30, 22, 0);

describe("formatMessageTime", () => {
  it("hoje mostra só a hora", () => {
    expect(formatMessageTime(new Date(2026, 10, 30, 9, 5).toISOString(), now, "pt")).toBe("09:05");
  });

  it("ontem leva o prefixo", () => {
    expect(formatMessageTime(new Date(2026, 10, 29, 21, 14).toISOString(), now, "pt")).toBe("ontem, 21:14");
  });

  it("antes disso mostra dia e mês", () => {
    expect(formatMessageTime(new Date(2026, 10, 28, 21, 14).toISOString(), now, "pt")).toBe("28 nov, 21:14");
  });

  it("em inglês usa o relógio de 12 horas", () => {
    const time = (date: Date) => formatMessageTime(date.toISOString(), now, "en").replace(/\s/g, " ");
    expect(time(new Date(2026, 10, 30, 9, 5))).toBe("9:05 AM");
    expect(time(new Date(2026, 10, 29, 21, 14))).toBe("yesterday, 9:14 PM");
    expect(time(new Date(2026, 10, 28, 21, 14))).toBe("Nov 28, 9:14 PM");
  });
});
