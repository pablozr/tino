import { afterEach, describe, expect, it } from "vitest";
import { HttpError } from "../http/http-error.ts";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { submitExercise } from "./submit-exercise.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
// 01-primeira: decidir só com opções (esperada 2); 02-segunda: explicar, só texto.
const decidir = { courseId: "exemplo", lessonId: "01-primeira" };
const explicar = { courseId: "exemplo", lessonId: "02-segunda" };

describe("submitExercise", () => {
  it("confere a opção no core, manda só o texto ao corretor e combina as notas", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "parcial" });
    const { assessment, rubric } = await submitExercise({ vault, grader, now }, decidir, { option: 2, text: "porque sim", elapsedMs: 900 });

    expect(assessment).toMatchObject({
      status: "corrigida",
      score: 75,
      option: { chosen: 2, expected: 2, correct: true },
      gradedBy: { by: "grader", model: "scripted", runId: "run-1" },
    });
    expect(rubric.expectedOption).toBe(2);
    expect(grader.calls).toHaveLength(1);
    expect(JSON.stringify(grader.calls[0])).not.toContain("expectedOption");
    expect(grader.calls[0]?.[0]).toMatchObject({ answer: "porque sim", criteria: ["Justifica"], context: "Opção escolhida: Duas" });
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("corrigida semeia os cartões da aula com a nota do exercício", async () => {
    const { vault } = await vaults.make();
    await submitExercise({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now }, explicar, { text: "não sei", elapsedMs: 10 });
    const card = (await vault.readReviewState()).cards["exemplo/02-segunda#check"];
    expect(card?.log).toHaveLength(1);
    expect(card?.log[0]?.rating).toBe(1);
  });

  it("resposta vazia vale 0 sem chamar o corretor", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const { assessment } = await submitExercise({ vault, grader, now }, explicar, { text: "  ", elapsedMs: 5 });
    expect(assessment).toMatchObject({ status: "corrigida", score: 0, gradedBy: { by: "core" } });
    expect(grader.calls).toHaveLength(0);
  });

  it("exercício sem campo de texto vale só pela opção, sem chamar o corretor", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const { assessment } = await submitExercise({ vault, grader, now }, decidir, { option: 2, text: "", elapsedMs: 5 });
    expect(assessment.score).toBe(100);
    expect(grader.calls).toHaveLength(0);
  });

  it("corretor inválido ou fora do ar deixa a avaliação pendente, sem cartões", async () => {
    for (const script of ["invalid", { error: "auth" }] as const) {
      const { vault } = await vaults.make();
      const { assessment } = await submitExercise({ vault, grader: createScriptedGrader(script), now }, explicar, { text: "algo", elapsedMs: 5 });
      expect(assessment).toMatchObject({ status: "pendente", score: null, gradedBy: null });
      expect(await vault.listAssessments()).toEqual([assessment]);
      expect((await vault.readReviewState()).cards).toEqual({});
    }
  });

  it("reenviar devolve a avaliação gravada e não chama o corretor de novo", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const first = await submitExercise({ vault, grader, now }, explicar, { text: "algo", elapsedMs: 5 });
    const second = await submitExercise({ vault, grader, now: () => new Date(2026, 10, 30, 13) }, explicar, { text: "outra", elapsedMs: 9 });
    expect(second.assessment).toEqual(first.assessment);
    expect(grader.calls).toHaveLength(1);
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it("aula inexistente dá 404 e opção fora do intervalo dá 400", async () => {
    const { vault } = await vaults.make();
    const deps = { vault, grader: createScriptedGrader({ verdict: "atendido" }), now };
    await expect(submitExercise(deps, { courseId: "exemplo", lessonId: "09-nada" }, { text: "x", elapsedMs: 1 })).rejects.toMatchObject({ status: 404 });
    const error = await submitExercise(deps, decidir, { option: 3, text: "x", elapsedMs: 1 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: "invalid_input" });
  });
});
