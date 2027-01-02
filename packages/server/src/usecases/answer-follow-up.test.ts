import { afterEach, describe, expect, it } from "vitest";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { answerFollowUp } from "./answer-follow-up.ts";
import { submitExercise } from "./submit-exercise.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
const later = () => new Date(2026, 10, 30, 12, 5, 0);
const explicar = { courseId: "exemplo", lessonId: "02-segunda" };
const reasoning = { steps: [{ quote: "a fila entrega" }, { quote: "então não perde", gap: "entregar não é processar" }], question: "E se o consumidor cair?" };
const text = "a fila entrega então não perde";

/** Avaliação corrigida com pergunta em aberto, montada pelo próprio envio do exercício. */
async function setup(extra: Parameters<typeof createScriptedGrader>[2] = {}) {
  const { vault } = await vaults.make();
  const serialize = createSerialQueue();
  const grader = createScriptedGrader({ verdict: "parcial" }, null, { reasoning, ...extra });
  const { assessment } = await submitExercise({ vault, grader, now, serialize }, explicar, { text, elapsedMs: 5, confidence: "acho" });
  return { vault, grader, serialize, assessment, deps: { vault, grader, now: later, serialize } };
}

describe("answerFollowUp", () => {
  it("grava a segunda resposta com o veredito e não mexe em nota, critérios, padrão nem revisão", async () => {
    const { vault, grader, assessment, deps } = await setup();
    const stateBefore = await vault.readReviewState();
    const { assessment: after, rubric } = await answerFollowUp(deps, explicar, { text: "ele confirma só no fim" });

    expect(after.followUp?.reply).toEqual({ text: "ele confirma só no fim", answeredAt: later().toISOString(), verdict: "fechou" });
    expect(after).toEqual({ ...assessment, followUp: { ...assessment.followUp, reply: after.followUp?.reply } });
    expect(rubric.criteria).not.toHaveLength(0);
    expect(await vault.listAssessments()).toEqual([after]);
    expect(await vault.readReviewState()).toEqual(stateBefore);
    expect(grader.followUpCalls).toHaveLength(1);
    expect(grader.followUpCalls[0]).toMatchObject({ steps: reasoning.steps, question: reasoning.question, reply: "ele confirma só no fim", exercise: { answer: text } });
  });

  it("devolve o motivo do veredito só na chamada que o deu, sem gravar", async () => {
    const { vault, deps } = await setup({ followUp: "ainda_nao" });
    const first = await answerFollowUp(deps, explicar, { text: "ele confirma só no fim" });
    expect(first.followUpReason).toBe("ok");
    expect(JSON.stringify(await vault.listAssessments())).not.toContain("followUpReason");
    expect(first.assessment.followUp?.reply).not.toHaveProperty("justification");
    expect(await answerFollowUp(deps, explicar, { text: "outra coisa" })).not.toHaveProperty("followUpReason");
  });

  it("pular grava skipped sem chamar o corretor", async () => {
    const { vault, grader, deps } = await setup();
    const { assessment } = await answerFollowUp(deps, explicar, { skip: true });
    expect(assessment.followUp).toEqual({ ...reasoning, skipped: true });
    expect(grader.followUpCalls).toHaveLength(0);
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("sem veredito do corretor a resposta fica gravada com verdict null e diz o motivo (card 395)", async () => {
    const { vault, deps } = await setup({ followUp: { error: "auth" } });
    const { assessment, gradingError } = await answerFollowUp(deps, explicar, { text: "ele confirma só no fim" });
    expect(assessment.followUp?.reply).toMatchObject({ text: "ele confirma só no fim", verdict: null });
    expect(gradingError).toBe("auth");
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("repetir a resposta sem veredito tenta de novo com o texto guardado e recupera depois do login (card 395)", async () => {
    const { vault, deps } = await setup({ followUp: { error: "auth" } });
    const failed = await answerFollowUp(deps, explicar, { text: "ele confirma só no fim" });
    expect(failed).toMatchObject({ assessment: { followUp: { reply: { verdict: null } } }, gradingError: "auth" });

    const grader = createScriptedGrader({ verdict: "parcial" }, null, { reasoning, followUp: "fechou" });
    const recovered = await answerFollowUp({ ...deps, grader }, explicar, { text: "outro texto" });
    expect(recovered).not.toHaveProperty("gradingError");
    expect(recovered.assessment.followUp?.reply).toEqual({ text: "ele confirma só no fim", answeredAt: failed.assessment.followUp?.reply?.answeredAt, verdict: "fechou" });
    expect(grader.followUpCalls).toHaveLength(1);
    expect(grader.followUpCalls[0]).toMatchObject({ reply: "ele confirma só no fim" });
    expect(await vault.listAssessments()).toEqual([recovered.assessment]);
  });

  it("veredito nulo não muda ao pular depois (card 395)", async () => {
    const { deps } = await setup({ followUp: { error: "auth" } });
    const failed = await answerFollowUp(deps, explicar, { text: "ele confirma só no fim" });
    const skipped = await answerFollowUp(deps, explicar, { skip: true });
    expect(skipped.assessment).toEqual(failed.assessment);
  });

  it("repetir depois da resposta devolve a mesma avaliação sem nova chamada", async () => {
    const { grader, deps } = await setup({ followUp: "ainda_nao" });
    const first = await answerFollowUp(deps, explicar, { text: "ele confirma só no fim" });
    const again = await answerFollowUp(deps, explicar, { text: "outra coisa" });
    const skipped = await answerFollowUp(deps, explicar, { skip: true });
    expect(first.assessment.followUp?.reply?.verdict).toBe("ainda_nao");
    expect(again.assessment).toEqual(first.assessment);
    expect(skipped.assessment).toEqual(first.assessment);
    expect(grader.followUpCalls).toHaveLength(1);
  });

  it("sem pergunta em aberto, ou com a avaliação pendente, devolve como está", async () => {
    const { vault } = await vaults.make();
    const serialize = createSerialQueue();
    const withoutQuestion = await submitExercise({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize }, explicar, { text, elapsedMs: 5, confidence: "acho" });
    const grader = createScriptedGrader({ verdict: "atendido" });
    const same = await answerFollowUp({ vault, grader, now: later, serialize }, explicar, { text: "x" });
    expect(same.assessment).toEqual(withoutQuestion.assessment);

    const pending = await setupPending();
    expect((await answerFollowUp(pending.deps, explicar, { text: "x" })).assessment).toEqual(pending.assessment);
    expect(grader.followUpCalls).toHaveLength(0);
  });

  it("sem avaliação do exercício dá 409 e aula inexistente dá 404", async () => {
    const { vault } = await vaults.make();
    const deps = { vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() };
    await expect(answerFollowUp(deps, explicar, { skip: true })).rejects.toMatchObject({ status: 409, code: "conflict" });
    await expect(answerFollowUp(deps, { courseId: "exemplo", lessonId: "09-nada" }, { skip: true })).rejects.toMatchObject({ status: 404 });
  });
});

async function setupPending() {
  const { vault } = await vaults.make();
  const serialize = createSerialQueue();
  const { assessment } = await submitExercise({ vault, grader: createScriptedGrader({ error: "auth" }), now, serialize }, explicar, { text, elapsedMs: 5, confidence: "acho" });
  return { assessment, deps: { vault, grader: createScriptedGrader({ verdict: "atendido" }), now: later, serialize } };
}
