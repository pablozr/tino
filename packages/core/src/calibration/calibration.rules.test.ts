import { describe, expect, it } from "vitest";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { confidenceCalibration } from "./calibration.rules.ts";
import { CALIBRATION } from "./calibration.schema.ts";
import type { Confidence } from "./calibration.types.ts";

function assessment(lessonId: string, score: number | null, confidence?: Confidence, extra: Partial<Assessment> = {}): Assessment {
  return {
    id: `c/${lessonId}#exercise@${score}-${confidence}-${extra.answeredAt ?? ""}`,
    item: { target: "exercise", courseId: "c", lessonId },
    answer: { text: "x", ...(confidence === undefined ? {} : { confidence }) },
    answeredAt: "2026-11-30T12:00:00-03:00",
    elapsedMs: null,
    status: "corrigida",
    score,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
    ...extra,
  };
}

const lessons = new Map<string, Pick<Lesson, "title" | "concepts">>([
  ["c/01-filas", { title: "Filas", concepts: ["fila", "idempotencia"] }],
  ["c/02-locks", { title: "Locks distribuídos" }],
]);

const SINCE = "2026-11-30";

describe("confidenceCalibration", () => {
  it("devolve os três níveis zerados sem avaliações", () => {
    expect(confidenceCalibration([], lessons, SINCE)).toEqual({
      levels: [
        { confidence: "certeza", graded: 0, right: 0 },
        { confidence: "acho", graded: 0, right: 0 },
        { confidence: "chute", graded: 0, right: 0 },
      ],
      overconfident: [],
    });
  });

  it("conta corrigidas e acertos por nível", () => {
    const result = confidenceCalibration(
      [
        assessment("01-filas", 100, "certeza"),
        assessment("01-filas", 20, "certeza"),
        assessment("02-locks", 80, "acho"),
        assessment("02-locks", 90, "chute"),
        assessment("02-locks", 10, "chute"),
      ],
      lessons,
      SINCE,
    );
    expect(result.levels).toEqual([
      { confidence: "certeza", graded: 2, right: 1 },
      { confidence: "acho", graded: 1, right: 1 },
      { confidence: "chute", graded: 2, right: 1 },
    ]);
  });

  it("ignora pendente, sem certeza, fora da janela e aula desconhecida", () => {
    const result = confidenceCalibration(
      [
        assessment("01-filas", null, "certeza", { status: "pendente" }),
        assessment("01-filas", 100),
        assessment("01-filas", 100, "certeza", { answeredAt: "2026-11-29T12:00:00-03:00" }),
        assessment("99-fora", 100, "certeza"),
        assessment("01-filas", 100, "certeza", { answeredAt: "2026-11-30T12:00:00-03:00" }),
      ],
      lessons,
      SINCE,
    );
    expect(result.levels[0]).toEqual({ confidence: "certeza", graded: 1, right: 1 });
    expect(result.levels[1]!.graded + result.levels[2]!.graded).toBe(0);
  });

  it("nota 60 com certeza é corrigida, mas não é acerto nem erro", () => {
    const result = confidenceCalibration([assessment("01-filas", 60, "certeza")], lessons, SINCE);
    expect(result.levels[0]).toEqual({ confidence: "certeza", graded: 1, right: 0 });
    expect(result.overconfident).toEqual([]);
  });

  it("conta o erro com certeza em cada conceito da aula e usa o título quando falta concepts", () => {
    const result = confidenceCalibration([assessment("01-filas", 10, "certeza"), assessment("02-locks", 0, "certeza")], lessons, SINCE);
    expect(result.overconfident).toEqual([
      { concept: "fila", count: 1 },
      { concept: "idempotencia", count: 1 },
      { concept: "Locks distribuídos", count: 1 },
    ]);
  });

  it("ordena por contagem e nome e corta no limite", () => {
    const many = new Map<string, Pick<Lesson, "title" | "concepts">>(
      ["a", "b", "c", "d", "e", "f"].map((id) => [`c/${id}`, { title: id.toUpperCase(), concepts: [id] }]),
    );
    const result = confidenceCalibration(
      [
        ...["f", "f", "e", "e", "e"].map((id) => assessment(id, 0, "certeza")),
        ...["d", "c", "b", "a"].map((id) => assessment(id, 0, "certeza")),
      ],
      many,
      SINCE,
    );
    expect(result.overconfident).toHaveLength(CALIBRATION.limit);
    expect(result.overconfident.map((o) => o.concept)).toEqual(["e", "f", "a", "b", "c"]);
    expect(result.overconfident[0]).toEqual({ concept: "e", count: 3 });
  });
});
