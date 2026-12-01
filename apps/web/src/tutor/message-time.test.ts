import { describe, expect, it } from "vitest";
import { formatMessageTime } from "./message-time.ts";

const now = new Date(2026, 10, 30, 22, 0);

describe("formatMessageTime", () => {
  it("hoje mostra só a hora", () => {
    expect(formatMessageTime(new Date(2026, 10, 30, 9, 5).toISOString(), now)).toBe("09:05");
  });

  it("ontem leva o prefixo", () => {
    expect(formatMessageTime(new Date(2026, 10, 29, 21, 14).toISOString(), now)).toBe("ontem, 21:14");
  });

  it("antes disso mostra dia e mês", () => {
    expect(formatMessageTime(new Date(2026, 10, 28, 21, 14).toISOString(), now)).toBe("28 nov, 21:14");
  });
});
