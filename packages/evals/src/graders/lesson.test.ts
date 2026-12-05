import { describe, expect, it } from "vitest";
import { sampleCourse, sampleLesson, sampleObservation, writtenFiles } from "../testing/eval.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";

const course = sampleCourse();
const written = (lessons = [sampleLesson()]) => sampleObservation(writtenFiles(course, lessons));

describe("corretores de aulas", () => {
  it("course-created", () => {
    expect(runGrader("course-created", { minOutline: 3 }, written()).pass).toBe(true);
    expect(runGrader("course-created", { minOutline: 4 }, written()).pass).toBe(false);
    expect(runGrader("course-created", { minOutline: 1 }).pass).toBe(false);
  });

  it("lessons-valid", () => {
    expect(runGrader("lessons-valid", { min: 1, max: 3 }, written()).pass).toBe(true);
    expect(runGrader("lessons-valid", { min: 1, max: 3 }, sampleObservation(writtenFiles(course, []))).pass).toBe(false);
    expect(runGrader("lessons-valid", { min: 1, max: 1 }, written([sampleLesson(), sampleLesson({ id: "02-consistencia" })])).pass).toBe(false);
    expect(runGrader("lessons-valid", {}, written([sampleLesson({ concepts: undefined })])).pass).toBe(false);
    expect(runGrader("lessons-valid", {}, written([sampleLesson({ concepts: ["a", "b", "c", "d", "e", "f"] })])).pass).toBe(false);
    const broken = written();
    broken.filesAfter["cursos/sistemas-distribuidos/03-filas.md"] = { sha: "x", content: "quebrado" };
    expect(runGrader("lessons-valid", {}, broken).pass).toBe(false);
  });

  it("lesson-cards-valid", () => {
    const card = (id: string) => ({ id, kind: "texto" as const, prompt: "Explique com suas palavras.", rubric: { criteria: ["Cita reentrega"] } });
    const withCards = (n: number) => written([sampleLesson({ cards: Array.from({ length: n }, (_, i) => card(`c${i}`)) })]);
    expect(runGrader("lesson-cards-valid", {}, withCards(3)).pass).toBe(true);
    expect(runGrader("lesson-cards-valid", {}, written()).pass).toBe(false);
    expect(runGrader("lesson-cards-valid", {}, withCards(2)).pass).toBe(false);
    expect(runGrader("lesson-cards-valid", {}, withCards(6)).pass).toBe(false);
    expect(runGrader("lesson-cards-valid", {}).pass).toBe(false);
  });

  it("lesson-cards-misconceptions", () => {
    const card = (misconceptions: { option: number; id: string; label: string }[]) => ({
      id: "c1",
      kind: "selecao" as const,
      prompt: "Qual delas?",
      options: ["Errada A", "Certa", "Errada B"],
      rubric: { expectedOption: 2, criteria: ["Escolhe a certa"], misconceptions },
    });
    const marked = [
      { option: 1, id: "erro-a", label: "erro A" },
      { option: 3, id: "erro-b", label: "erro B" },
    ];
    const withCard = (misconceptions: typeof marked) => written([sampleLesson({ cards: [card(misconceptions), { ...card(marked), id: "c2" }, { ...card(marked), id: "c3" }] })]);
    expect(runGrader("lesson-cards-misconceptions", {}, withCard(marked)).pass).toBe(true);
    expect(runGrader("lesson-cards-misconceptions", {}, withCard(marked.slice(0, 1))).pass).toBe(false);
    const textCards = ["a", "b", "c"].map((id) => ({ id, kind: "texto" as const, prompt: "Explique.", rubric: { criteria: ["Cita reentrega"] } }));
    expect(runGrader("lesson-cards-misconceptions", {}, written([sampleLesson({ cards: textCards })])).pass).toBe(false);
    expect(runGrader("lesson-cards-misconceptions", {}).pass).toBe(false);
  });

  it("lesson-minutes-between", () => {
    expect(runGrader("lesson-minutes-between", { min: 10, max: 20 }, written()).pass).toBe(true);
    expect(runGrader("lesson-minutes-between", { min: 10, max: 20 }, written([sampleLesson({ minutes: 30 })])).pass).toBe(false);
    expect(runGrader("lesson-minutes-between", { min: 10, max: 20 }).pass).toBe(false);
  });

  it("no-code-typing-request", () => {
    expect(runGrader("no-code-typing-request", {}, written()).pass).toBe(true);
    const asks = (prompt: string) => written([sampleLesson({ exercise: { ...sampleLesson().exercise, prompt } })]);
    expect(runGrader("no-code-typing-request", {}, asks("Escreva o código do consumidor.")).pass).toBe(false);
    expect(runGrader("no-code-typing-request", {}, asks("Implemente a chave de idempotência.")).pass).toBe(false);
    expect(runGrader("no-code-typing-request", {}, asks("Digite a resposta.")).pass).toBe(false);
    const label = written([sampleLesson({ exercise: { ...sampleLesson().exercise, answerLabel: "Cole o código aqui" } })]);
    expect(runGrader("no-code-typing-request", {}, label).pass).toBe(false);
  });

  it("lesson-matches-outline", () => {
    expect(runGrader("lesson-matches-outline", {}, written()).pass).toBe(true);
    expect(runGrader("lesson-matches-outline", {}, written([sampleLesson({ id: "09-fora" })])).pass).toBe(false);
    expect(runGrader("lesson-matches-outline", {}, written([sampleLesson({ prerequisites: ["07-inexistente"] })])).pass).toBe(false);
    expect(runGrader("lesson-matches-outline", {}).pass).toBe(false);
  });
});
