import { describe, expect, it, onTestFinished, vi } from "vitest";
import { addDays, daysBetween, lastNDates, toLocalDate } from "./date.rules.ts";

describe("datas", () => {
  it("formata no fuso local como AAAA-MM-DD", () => {
    expect(toLocalDate(new Date(2026, 10, 30, 23, 59))).toBe("2026-11-30");
    expect(toLocalDate(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
  });

  it("acompanha o fuso do processo quando ele muda com o app aberto", () => {
    onTestFinished(() => void vi.unstubAllEnvs());
    const late = new Date("2026-12-01T01:00:00Z");
    vi.stubEnv("TZ", "America/Sao_Paulo");
    expect(toLocalDate(late)).toBe("2026-11-30");
    vi.stubEnv("TZ", "Asia/Tokyo");
    expect(toLocalDate(late)).toBe("2026-12-01");
  });

  it("soma dias atravessando mês e ano", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("conta dias entre datas", () => {
    expect(daysBetween("2026-11-20", "2026-11-30")).toBe(10);
    expect(daysBetween("2026-11-30", "2026-11-20")).toBe(-10);
  });

  it("lista as últimas N datas da mais antiga para a mais nova", () => {
    expect(lastNDates("2026-11-30", 3)).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(lastNDates("2026-03-02", 14)).toHaveLength(14);
  });
});
