import { describe, expect, it } from "vitest";
import { exerciseKindLabel, lessonOutline, lessonRefKey, revealRubric, toPublicLesson } from "./lesson.rules.ts";
import { sampleLesson } from "./lesson.test-data.ts";

describe("regras da aula", () => {
  it("a aula pública não contém a régua", () => {
    const lesson = sampleLesson();
    const json = JSON.stringify(toPublicLesson(lesson));
    expect(json).not.toContain("rubric");
    expect(json).not.toContain("expectedOption");
    expect(json).not.toContain("Cita reentrega");
    expect(revealRubric(lesson)).toEqual(lesson.exercise.rubric);
  });

  it("gera o índice da aula", () => {
    expect(lessonOutline(sampleLesson())).toEqual([
      { anchor: "entrega-ao-menos-uma-vez", label: "Entrega ao menos uma vez" },
      { anchor: "chaves-de-idempotencia", label: "Chaves de idempotência" },
      { anchor: "exemplo", label: "Exemplo" },
      { anchor: "exercicio", label: "Exercício: Decidir" },
      { anchor: "checagem", label: "Checagem" },
    ]);
  });

  it("omite a checagem quando não há check e evita âncoras repetidas", () => {
    const lesson = sampleLesson({ check: undefined, explanation: "### Exemplo\n\na\n\n### Exemplo\n\nb" });
    expect(lessonOutline(lesson).map((e) => e.anchor)).toEqual(["exemplo-2", "exemplo-3", "exemplo", "exercicio"]);
  });

  it("monta a chave e o rótulo", () => {
    expect(lessonRefKey({ courseId: "sd", lessonId: "03-filas" })).toBe("sd/03-filas");
    expect(exerciseKindLabel("explicar")).toBe("Explicar de volta");
  });
});
