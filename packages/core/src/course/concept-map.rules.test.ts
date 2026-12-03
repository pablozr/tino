import { describe, expect, it } from "vitest";
import { sampleLesson } from "../lesson/lesson.test-data.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { applyConceptMap, conceptMapTargets } from "./concept-map.rules.ts";
import type { Course } from "./course.types.ts";

const course: Course = {
  id: "c",
  title: "Curso",
  goal: "g",
  createdAt: "2026-11-30",
  description: "Descrição",
  outline: [
    { id: "01-base", title: "Base", concepts: [{ id: "a", label: "A" }] },
    { id: "02-meio", title: "Meio" },
    { id: "03-fim", title: "Fim", minutes: 12 },
  ],
};

const lessons = (entries: Record<string, string[] | undefined>): Map<string, Lesson> =>
  new Map(Object.entries(entries).map(([id, concepts]) => [id, sampleLesson({ id, concepts })]));

describe("conceptMapTargets", () => {
  it("pula os itens que já têm conceitos", () => {
    expect(conceptMapTargets(course, new Map()).map((t) => t.id)).toEqual(["02-meio", "03-fim"]);
  });

  it("mustInclude descarta ids de itens fixos e ids já exigidos de alvos anteriores", () => {
    const targets = conceptMapTargets(course, lessons({ "02-meio": ["a", "b", "c"], "03-fim": ["c", "d"] }));
    expect(targets.map((t) => t.mustInclude)).toEqual([["b", "c"], ["d"]]);
  });
});

describe("applyConceptMap", () => {
  const draft = (outline: { id: string; concepts: { id: string; label: string; requires?: string[] }[] }[]) => ({ outline });

  it("mescla mantendo títulos e itens fixos", () => {
    const result = applyConceptMap(
      course,
      lessons({ "02-meio": ["b"] }),
      draft([
        { id: "02-meio", concepts: [{ id: "b", label: "B", requires: ["a"] }] },
        { id: "03-fim", concepts: [{ id: "c", label: "C", requires: ["a", "b"] }] },
      ]),
    );
    expect(result).toEqual({
      ok: true,
      value: {
        ...course,
        outline: [
          course.outline[0],
          { id: "02-meio", title: "Meio", concepts: [{ id: "b", label: "B", requires: ["a"] }] },
          { id: "03-fim", title: "Fim", minutes: 12, concepts: [{ id: "c", label: "C", requires: ["a", "b"] }] },
        ],
      },
    });
  });

  it("recusa ids trocados, fora de ordem ou faltando", () => {
    const concepts = [{ id: "x", label: "X" }];
    for (const outline of [
      [{ id: "02-meio", concepts }, { id: "outro", concepts: [{ id: "y", label: "Y" }] }],
      [{ id: "03-fim", concepts }, { id: "02-meio", concepts: [{ id: "y", label: "Y" }] }],
      [{ id: "02-meio", concepts }],
    ]) {
      const result = applyConceptMap(course, new Map(), draft(outline));
      expect(!result.ok && result.error[0]?.path).toBe("outline");
    }
  });

  it("recusa rascunho sem os conceitos da aula escrita", () => {
    const result = applyConceptMap(
      course,
      lessons({ "02-meio": ["b", "c"] }),
      draft([
        { id: "02-meio", concepts: [{ id: "b", label: "B" }] },
        { id: "03-fim", concepts: [{ id: "d", label: "D" }] },
      ]),
    );
    expect(!result.ok && result.error).toEqual([expect.objectContaining({ path: "outline.0.concepts", message: expect.stringContaining("c") })]);
  });

  it("recusa requires para frente", () => {
    const result = applyConceptMap(
      course,
      new Map(),
      draft([
        { id: "02-meio", concepts: [{ id: "b", label: "B", requires: ["c"] }] },
        { id: "03-fim", concepts: [{ id: "c", label: "C" }] },
      ]),
    );
    expect(!result.ok && result.error[0]?.message).toContain("c precisa ser declarado antes de b");
  });
});
