import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import {
  assessmentsSectionOf,
  conceptStats,
  renderAssessmentsSection,
  replaceAssessmentsSection,
  stripAssessmentsSection,
} from "./profile-assessments.rules.ts";

function assessment(lessonId: string, score: number | null, status: "corrigida" | "pendente" = "corrigida"): Assessment {
  return {
    id: `c/${lessonId}#exercise@${score}-${status}`,
    item: { target: "exercise", courseId: "c", lessonId },
    answer: { text: "x" },
    answeredAt: "2026-11-30T10:00:00-03:00",
    elapsedMs: null,
    status,
    score,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  };
}

const lessons = new Map<string, Pick<Lesson, "title" | "concepts">>([
  ["c/01-filas", { title: "Filas", concepts: ["fila", "idempotencia"] }],
  ["c/02-locks", { title: "Locks distribuídos" }],
]);

describe("conceptStats", () => {
  it("conta a nota para todos os conceitos da aula e usa o título quando não há concepts", () => {
    const stats = conceptStats([assessment("01-filas", 90), assessment("01-filas", 70), assessment("02-locks", 40)], lessons);
    expect(stats).toEqual([
      { concept: "fila", average: 80, count: 2 },
      { concept: "idempotencia", average: 80, count: 2 },
      { concept: "Locks distribuídos", average: 40, count: 1 },
    ]);
  });

  it("ignora pendentes e aulas desconhecidas", () => {
    expect(conceptStats([assessment("01-filas", null, "pendente"), assessment("09-nada", 10)], lessons)).toEqual([]);
  });
});

describe("renderAssessmentsSection", () => {
  it("firme exige média 80 e duas avaliações; frágil é média abaixo de 60", () => {
    const section = renderAssessmentsSection([
      { concept: "fila", average: 85, count: 2 },
      { concept: "cache", average: 95, count: 1 },
      { concept: "locks", average: 40, count: 1 },
      { concept: "retry", average: 70, count: 3 },
    ]);
    expect(section).toContain("### Firmes\n- fila — média 85 (2 avaliações)");
    expect(section).toContain("### Frágeis\n- locks — média 40 (1 avaliação)");
    expect(section).not.toContain("cache");
    expect(section).not.toContain("retry");
    expect(section.startsWith("<!-- tino:avaliacoes:inicio -->\n## Avaliações")).toBe(true);
    expect(section.endsWith("<!-- tino:avaliacoes:fim -->")).toBe(true);
  });

  it("não escreve nada quando não há conceito firme nem frágil", () => {
    expect(renderAssessmentsSection([{ concept: "retry", average: 70, count: 3 }])).toBe("");
  });
});

describe("seção no corpo do perfil", () => {
  const section = renderAssessmentsSection([{ concept: "locks", average: 40, count: 1 }]);

  it("anexa no fim e a substituição é idempotente", () => {
    const once = replaceAssessmentsSection("Dev backend.", section);
    expect(once).toBe(`Dev backend.\n\n${section}`);
    expect(replaceAssessmentsSection(once, section)).toBe(once);
  });

  it("substitui no lugar, preservando o texto antes e depois", () => {
    const body = `Antes.\n\n${section}\n\n## Depois\nTexto.`;
    const next = renderAssessmentsSection([{ concept: "fila", average: 30, count: 2 }]);
    const replaced = replaceAssessmentsSection(body, next);
    expect(replaced).toBe(`Antes.\n\n${next}\n\n## Depois\nTexto.`);
    expect(replaced).not.toContain("locks");
  });

  it("seção vazia remove o bloco", () => {
    expect(replaceAssessmentsSection(`Antes.\n\n${section}`, "")).toBe("Antes.");
    expect(replaceAssessmentsSection("Antes.", "")).toBe("Antes.");
  });

  it("extrai e retira a seção", () => {
    const body = `Antes.\n\n${section}\n\nDepois.`;
    expect(assessmentsSectionOf(body)).toBe(section);
    expect(assessmentsSectionOf("Antes.")).toBe("");
    expect(stripAssessmentsSection(body)).toBe("Antes.\n\nDepois.");
  });
});
