import { describe, expect, it } from "vitest";
import { formatPlanMarkdown, formatProfileMarkdown, parsePlanMarkdown, parseProfileMarkdown } from "./profile.format.ts";

describe("perfil e plano", () => {
  it("perfil faz ida e volta", () => {
    const profile = { updatedAt: "2026-11-30", repos: ["C:/Projetos/api"], body: "Quer virar backend sênior." };
    expect(parseProfileMarkdown(formatProfileMarkdown(profile))).toEqual({ ok: true, value: profile });
  });

  it("plano faz ida e volta e aplica o padrão de 25 minutos", () => {
    const plan = { currentCourse: "sistemas-distribuidos", dailyMinutes: 40, startedOn: "2026-11-30", weeks: 12, body: "Foco em filas." };
    expect(parsePlanMarkdown(formatPlanMarkdown(plan))).toEqual({ ok: true, value: plan });
    expect(parsePlanMarkdown("---\ncurrentCourse: x\n---\n")).toEqual({ ok: true, value: { currentCourse: "x", dailyMinutes: 25, body: "" } });
  });

  it("recusa valores fora do intervalo apontando o campo", () => {
    const parsed = parsePlanMarkdown("---\ndailyMinutes: 5\n---\n");
    expect(!parsed.ok && parsed.error.path).toBe("dailyMinutes");
    expect(parseProfileMarkdown("sem frontmatter").ok).toBe(false);
  });
});
