import { setTimeout as sleep } from "node:timers/promises";
import type { GradeItem, GraderPort, MistakePattern } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { HttpError } from "../http/http-error.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createGradePending } from "./grade-pending.ts";
import { submitExercise } from "./submit-exercise.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
// 01-primeira: decidir só com opções (esperada 2); 02-segunda: explicar, só texto.
const decidir = { courseId: "exemplo", lessonId: "01-primeira" };
const explicar = { courseId: "exemplo", lessonId: "02-segunda" };

/** Corretor que segura a resposta até `release()`, para agir enquanto o exercício está sendo corrigido. */
function gatedGrader(script: Parameters<typeof createScriptedGrader>[0]) {
  const scripted = createScriptedGrader(script);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let markCalled!: () => void;
  const called = new Promise<void>((resolve) => (markCalled = resolve));
  const grader: GraderPort = {
    async grade(input: { items: GradeItem[]; knownMistakes: MistakePattern[] }) {
      markCalled();
      await gate;
      return scripted.grade(input);
    },
  };
  return { grader, called, release };
}

describe("submitExercise", () => {
  it("confere a opção no core, manda só o texto ao corretor e combina as notas", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "parcial" });
    const { assessment, rubric } = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, decidir, { option: 2, text: "porque sim", elapsedMs: 900 });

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
    await submitExercise({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now, serialize: createSerialQueue() }, explicar, { text: "não sei", elapsedMs: 10 });
    const card = (await vault.readReviewState()).cards["exemplo/02-segunda#check"];
    expect(card?.log).toHaveLength(1);
    expect(card?.log[0]?.rating).toBe(1);
  });

  it("resposta vazia vale 0 sem chamar o corretor", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const { assessment } = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, explicar, { text: "  ", elapsedMs: 5 });
    expect(assessment).toMatchObject({ status: "corrigida", score: 0, gradedBy: { by: "core" } });
    expect(grader.calls).toHaveLength(0);
  });

  it("exercício sem campo de texto vale só pela opção, sem chamar o corretor", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const { assessment } = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, decidir, { option: 2, text: "", elapsedMs: 5 });
    expect(assessment.score).toBe(100);
    expect(grader.calls).toHaveLength(0);
  });

  it("corretor inválido ou fora do ar deixa a avaliação pendente, sem cartões", async () => {
    for (const script of ["invalid", { error: "auth" }] as const) {
      const { vault } = await vaults.make();
      const { assessment } = await submitExercise({ vault, grader: createScriptedGrader(script), now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5 });
      expect(assessment).toMatchObject({ status: "pendente", score: null, gradedBy: null });
      expect(await vault.listAssessments()).toEqual([assessment]);
      expect((await vault.readReviewState()).cards).toEqual({});
    }
  });

  it("reenviar devolve a avaliação gravada e não chama o corretor de novo", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const first = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5 });
    const second = await submitExercise({ vault, grader, now: () => new Date(2026, 10, 30, 13), serialize: createSerialQueue() }, explicar, { text: "outra", elapsedMs: 9 });
    expect(second.assessment).toEqual(first.assessment);
    expect(grader.calls).toHaveLength(1);
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it("aula inexistente dá 404 e opção fora do intervalo dá 400", async () => {
    const { vault } = await vaults.make();
    const deps = { vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() };
    await expect(submitExercise(deps, { courseId: "exemplo", lessonId: "09-nada" }, { text: "x", elapsedMs: 1 })).rejects.toMatchObject({ status: 404 });
    const error = await submitExercise(deps, decidir, { option: 3, text: "x", elapsedMs: 1 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: "invalid_input" });
  });

  it("o corretor roda fora da fila", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const g = gatedGrader({ verdict: "atendido" });
    const submitting = submitExercise({ vault, grader: g.grader, now, serialize }, explicar, { text: "algo", elapsedMs: 5 });
    await g.called;
    const order: string[] = [];
    const queued = serialize(async () => {
      order.push("fila");
    });
    await sleep(30);
    expect(order).toEqual(["fila"]);
    await queued;
    expect((await vault.listAssessments())[0]?.status).toBe("pendente");

    g.release();
    const { assessment } = await submitting;
    expect(assessment).toMatchObject({ status: "corrigida", score: 100 });
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("se o lote corrigir antes, devolve a versão relida sem reaplicar", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const g = gatedGrader({ verdict: "atendido" });
    const submitting = submitExercise({ vault, grader: g.grader, now, serialize }, explicar, { text: "algo", elapsedMs: 5 });
    await g.called;
    await createGradePending({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now, serialize })();
    g.release();
    const { assessment } = await submitting;

    expect(assessment).toMatchObject({ status: "corrigida", score: 0 });
    expect(await vault.listAssessments()).toEqual([assessment]);
    const log = (await vault.readReviewState()).cards["exemplo/02-segunda#check"]?.log;
    expect(log).toHaveLength(1);
    expect(log?.[0]?.rating).toBe(1);
  });
});
