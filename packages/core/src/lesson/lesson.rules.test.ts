import { describe, expect, it } from "vitest";
import { lessonRefKey, revealRubric, toPublicLesson } from "./lesson.rules.ts";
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

  it("monta a chave", () => {
    expect(lessonRefKey({ courseId: "sd", lessonId: "03-filas" })).toBe("sd/03-filas");
  });
});
