import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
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
const later = () => new Date(2026, 10, 30, 12, 5, 0);
// 01-primeira: decidir só com opções (esperada 2); 02-segunda: explicar, só texto.
const decidir = { courseId: "exemplo", lessonId: "01-primeira" };
const explicar = { courseId: "exemplo", lessonId: "02-segunda" };

const pattern = { id: "x-y", label: "L" };
const reasoning = { steps: [{ quote: "algo" }, { quote: "porque sim", gap: "não explica" }], question: "Por que sim?" };

/** Declara o padrão x-y na opção 1 do exercício da aula 01 e a-b numa aula 02 com um cartão de seleção. */
async function declareMistakes(root: string) {
  const first = join(root, "cursos", "exemplo", "01-primeira.md");
  const marked = "    expectedOption: 2\n    misconceptions:\n      - option: 1\n        id: x-y\n        label: L\n";
  await writeFile(first, (await readFile(first, "utf-8")).replace("    expectedOption: 2\n", marked));
  const second = join(root, "cursos", "exemplo", "02-segunda.md");
  const plain = (id: string) => ["  - id: " + id, "    kind: selecao", "    prompt: Qual?", "    options:", "      - A", "      - B", "    rubric:", "      expectedOption: 1", "      criteria:", "        - Escolhe A"];
  const card = [
    "cards:",
    "  - id: sel",
    "    kind: selecao",
    "    prompt: Qual?",
    "    options:",
    "      - A",
    "      - B",
    "    rubric:",
    "      expectedOption: 1",
    "      misconceptions:",
    "        - option: 2",
    "          id: a-b",
    "          label: M",
    "      criteria:",
    "        - Escolhe A",
    ...plain("sel-2"),
    ...plain("sel-3"),
    "",
  ].join("\n");
  await writeFile(second, (await readFile(second, "utf-8")).replace("check:", card + "check:"));
}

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
    checkFollowUp: scripted.checkFollowUp,
  };
  return { grader, called, release };
}

describe("submitExercise", () => {
  it("confere a opção no core, manda só o texto ao corretor e combina as notas", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "parcial" });
    const { assessment, rubric } = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, decidir, { option: 2, text: "porque sim", elapsedMs: 900, confidence: "acho" });

    expect(assessment).toMatchObject({
      status: "corrigida",
      score: 75,
      option: { chosen: 2, expected: 2, correct: true },
      gradedBy: { by: "grader", model: "scripted", runId: "run-1" },
    });
    expect(rubric.expectedOption).toBe(2);
    expect(grader.calls).toHaveLength(1);
    expect(JSON.stringify(grader.calls[0])).not.toContain("expectedOption");
    expect(grader.calls[0]?.[0]).toMatchObject({ answer: "porque sim", criteria: ["Justifica"], context: "Opção escolhida: 2. Duas" });
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("opção errada com padrão e sem texto grava o erro vindo da opção", async () => {
    const { vault, root } = await vaults.make();
    await declareMistakes(root);
    const { assessment } = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() }, decidir, { option: 1, text: "", elapsedMs: 5, confidence: "acho" });
    expect(assessment).toMatchObject({ status: "corrigida", mistake: { ...pattern, source: "opcao" } });
  });

  it("o padrão do corretor vale quando a nota fica abaixo de certa, e some quando todos os critérios são atendidos", async () => {
    const { vault, root } = await vaults.make();
    await declareMistakes(root);
    const partial = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "parcial" }, { id: "g-h", label: "G" }), now, serialize: createSerialQueue() }, decidir, { option: 2, text: "meio certo", elapsedMs: 5, confidence: "acho" });
    expect(partial.assessment).toMatchObject({ score: 75, mistake: { id: "g-h", label: "G", source: "corretor" } });

    const other = await vaults.make();
    const right = await submitExercise({ vault: other.vault, grader: createScriptedGrader({ verdict: "atendido" }, pattern), now, serialize: createSerialQueue() }, decidir, { option: 2, text: "certo", elapsedMs: 5, confidence: "acho" });
    expect(right.assessment).toMatchObject({ score: 100, mistake: null });
  });

  it("manda ao corretor os padrões declarados em todas as aulas do curso, ordenados por id", async () => {
    const { vault, root } = await vaults.make();
    await declareMistakes(root);
    const grader = createScriptedGrader({ verdict: "atendido" });
    await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
    expect(grader.knownCalls[0]).toEqual([{ id: "a-b", label: "M" }, pattern]);
  });

  it("corrigida semeia os cartões da aula com a nota do exercício", async () => {
    const { vault } = await vaults.make();
    await submitExercise({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now, serialize: createSerialQueue() }, explicar, { text: "não sei", elapsedMs: 10, confidence: "acho" });
    const card = (await vault.readReviewState()).cards["exemplo/02-segunda#check"];
    expect(card?.log).toHaveLength(1);
    expect(card?.log[0]?.rating).toBe(1);
  });

  it("corrigida só no dia seguinte, os cartões contam a partir do dia da resposta", async () => {
    const { vault } = await vaults.make();
    let clock = now();
    const scripted = createScriptedGrader({ verdict: "atendido" });
    const grader: GraderPort = { ...scripted, grade: (input) => ((clock = new Date(2026, 11, 1, 12)), scripted.grade(input)) };
    await submitExercise({ vault, grader, now: () => clock, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 10, confidence: "acho" });
    expect((await vault.readReviewState()).cards["exemplo/02-segunda#check"]?.log[0]?.at).toBe(now().toISOString());
  });

  it("exercício certo marcado como chute semeia os cartões com Hard e grava a certeza", async () => {
    const { vault } = await vaults.make();
    const { assessment } = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() }, decidir, { option: 2, text: "", elapsedMs: 5, confidence: "chute" });
    expect(assessment).toMatchObject({ score: 100, answer: { confidence: "chute" } });
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#check"]?.log[0]?.rating).toBe(2);
  });

  it("grava o raciocínio do corretor como followUp e pede reasoning só para o exercício", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "parcial" }, null, { reasoning });
    const { assessment } = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, explicar, { text: "algo porque sim", elapsedMs: 5, confidence: "acho" });
    expect(grader.calls[0]?.[0]).toMatchObject({ withReasoning: true });
    expect(assessment.followUp).toEqual(reasoning);
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("sem raciocínio do corretor, a avaliação corrigida não tem followUp", async () => {
    const { vault } = await vaults.make();
    const { assessment } = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
    expect(assessment.status).toBe("corrigida");
    expect(assessment).not.toHaveProperty("followUp");
  });

  it("corrigida só pela opção (core) não tem followUp", async () => {
    const { vault } = await vaults.make();
    const { assessment } = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "atendido" }, null, { reasoning }), now, serialize: createSerialQueue() }, decidir, { option: 2, text: "", elapsedMs: 5, confidence: "acho" });
    expect(assessment).toMatchObject({ status: "corrigida", gradedBy: { by: "core" } });
    expect(assessment).not.toHaveProperty("followUp");
  });

  it("resposta vazia vale 0 sem chamar o corretor", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const { assessment } = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, explicar, { text: "  ", elapsedMs: 5, confidence: "acho" });
    expect(assessment).toMatchObject({ status: "corrigida", score: 0, gradedBy: { by: "core" } });
    expect(grader.calls).toHaveLength(0);
  });

  it("exercício sem campo de texto vale só pela opção, sem chamar o corretor", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const { assessment } = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, decidir, { option: 2, text: "", elapsedMs: 5, confidence: "acho" });
    expect(assessment.score).toBe(100);
    expect(grader.calls).toHaveLength(0);
  });

  it("corretor inválido ou fora do ar deixa a avaliação pendente, sem cartões, e diz o motivo (card 395)", async () => {
    for (const [script, kind] of [["invalid", "invalid"], [{ error: "auth" }, "auth"], [{ error: "network" }, "network"]] as const) {
      const { vault } = await vaults.make();
      const { assessment, gradingError } = await submitExercise({ vault, grader: createScriptedGrader(script), now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
      expect(assessment).toMatchObject({ status: "pendente", score: null, gradedBy: null });
      expect(gradingError).toBe(kind);
      expect(await vault.listAssessments()).toEqual([assessment]);
      expect((await vault.readReviewState()).cards).toEqual({});
    }
  });

  it("corrigida não devolve motivo de falha (card 395)", async () => {
    const { vault } = await vaults.make();
    const result = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
    expect(result.assessment.status).toBe("corrigida");
    expect(result).not.toHaveProperty("gradingError");
  });

  it("reenviar uma avaliação pendente tenta corrigir de novo com a resposta guardada e recupera depois do login (card 395)", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const failed = await submitExercise({ vault, grader: createScriptedGrader({ error: "auth" }), now, serialize }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
    expect(failed).toMatchObject({ assessment: { status: "pendente" }, gradingError: "auth" });

    const recovered = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now: later, serialize }, explicar, { text: "outra resposta", elapsedMs: 99, confidence: "certeza" });
    expect(recovered).not.toHaveProperty("gradingError");
    expect(recovered.assessment).toMatchObject({
      id: failed.assessment.id,
      status: "corrigida",
      score: 100,
      answer: { text: "algo", confidence: "acho" },
      gradedBy: { by: "grader" },
    });
    expect(await vault.listAssessments()).toEqual([recovered.assessment]);
    expect((await vault.readReviewState()).cards["exemplo/02-segunda#check"]?.log).toHaveLength(1);
  });

  it("reenviar devolve a avaliação gravada e não chama o corretor de novo", async () => {
    const { vault } = await vaults.make();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const first = await submitExercise({ vault, grader, now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
    const second = await submitExercise({ vault, grader, now: () => new Date(2026, 10, 30, 13), serialize: createSerialQueue() }, explicar, { text: "outra", elapsedMs: 9, confidence: "acho" });
    expect(second.assessment).toEqual(first.assessment);
    expect(grader.calls).toHaveLength(1);
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it("aula inexistente dá 404 e opção fora do intervalo dá 400", async () => {
    const { vault } = await vaults.make();
    const deps = { vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() };
    await expect(submitExercise(deps, { courseId: "exemplo", lessonId: "09-nada" }, { text: "x", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 404 });
    const error = await submitExercise(deps, decidir, { option: 3, text: "x", elapsedMs: 1, confidence: "acho" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 400, code: "invalid_input" });
  });

  it("exercício de escolha sem opção marcada dá 400 e não grava", async () => {
    const { vault } = await vaults.make();
    const deps = { vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() };
    await expect(submitExercise(deps, decidir, { text: "porque sim", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 400, code: "invalid_input" });
    expect(await vault.listAssessments()).toEqual([]);
  });

  it("o corretor roda fora da fila", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const g = gatedGrader({ verdict: "atendido" });
    const submitting = submitExercise({ vault, grader: g.grader, now, serialize }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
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
    const submitting = submitExercise({ vault, grader: g.grader, now, serialize }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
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
