import { cp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { applyAssessment, dueCards } from "@tino/core";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMemoryVault } from "../../../agent/src/testing/memory-vault.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { answerCard } from "./answer-card.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "./ensure-today.ts";
import { reviewAssessments } from "./review-assessments.ts";

const vaults = createTempVaults();
const now = () => new Date(2026, 10, 30, 12, 0, 0);
const ref = { courseId: "exemplo", lessonId: "01-primeira" };

const cards = `cards:
  - id: sel
    kind: selecao
    prompt: Qual vale?
    options:
      - Uma
      - Duas
    rubric:
      expectedOption: 2
      criteria:
        - Escolhe Duas
  - id: txt-a
    kind: texto
    prompt: Explique A.
    rubric:
      criteria:
        - Cita A
  - id: txt-b
    kind: texto
    prompt: Explique B.
    rubric:
      criteria:
        - Cita B
`;

async function readSeed() {
  const { vault, root } = await vaults.make();
  const file = join(root, "cursos", "exemplo", "01-primeira.md");
  await writeFile(file, (await readFile(file, "utf-8")).replace("check:", `${cards}check:`));
  const [first, second, course, profile, plan, progress] = await Promise.all([
    vault.readLesson(ref), vault.readLesson({ ...ref, lessonId: "02-segunda" }), vault.readCourse(ref.courseId),
    vault.readProfile(), vault.readPlan(), vault.readProgress(),
  ]);
  if (!first.ok || !second.ok || !course.ok || !profile || !plan) throw new Error("Cofre de teste incompleto.");
  return {
    lessons: [first.value, second.value].map((lesson) => ({ courseId: ref.courseId, lesson })),
    courses: [course.value], profile, plan, progress,
  };
}

let seed: Awaited<ReturnType<typeof readSeed>>;
beforeAll(async () => { seed = await readSeed(); });
afterAll(() => vaults.cleanup());

/** Cada caso começa com a mesma aula e sessão, sem copiar nem gravar o cofre em disco. */
async function setup() {
  const { progress, ...initial } = structuredClone(seed);
  const { vault } = createMemoryVault(initial);
  await vault.writeProgress(progress);
  await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
  const gradePending = vi.fn(async () => {});
  return { vault, deps: { vault, now, gradePending, log: () => {} }, gradePending };
}

describe("answerCard", () => {
  it.each([
    { name: "certa e rápida", option: 2, elapsedMs: 5000, score: 100, rating: 4 },
    { name: "certa e lenta", option: 2, elapsedMs: 30_000, score: 100, rating: 3 },
    { name: "errada", option: 1, elapsedMs: 5000, score: 0, rating: 1 },
  ])("seleção $name é corrigida pelo core e reagenda o cartão", async ({ option, elapsedMs, score, rating }) => {
    const { vault, deps } = await setup();
    const { assessment, rubric } = await answerCard(deps, { ...ref, cardId: "sel", option, text: "", elapsedMs, confidence: "acho" });

    expect(assessment).toMatchObject({ status: "corrigida", score, gradedBy: { by: "core" }, elapsedMs });
    expect(rubric.expectedOption).toBe(2);
    const card = (await vault.readReviewState()).cards["exemplo/01-primeira#sel"];
    expect(card?.log).toMatchObject([{ rating, assessmentId: assessment.id }]);
    expect(card?.pendingAssessmentId).toBeNull();
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("seleção sem opção marcada dá 400 e não grava nem reagenda", async () => {
    const { vault, deps } = await setup();
    await expect(answerCard(deps, { ...ref, cardId: "sel", text: "", elapsedMs: 1000, confidence: "acho" })).rejects.toMatchObject({ status: 400, code: "invalid_input" });
    expect(await vault.listAssessments()).toEqual([]);
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log).toEqual([]);
  });

  it("seleção certa e rápida marcada como chute limita o cartão a Hard e grava a certeza", async () => {
    const { vault, deps } = await setup();
    const { assessment } = await answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 5000, confidence: "chute" });
    expect(assessment).toMatchObject({ score: 100, answer: { option: 2, confidence: "chute" } });
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log[0]?.rating).toBe(2);
  });

  it("seleção errada com padrão declarado grava o erro vindo da opção", async () => {
    const { vault, deps } = await setup();
    const lesson = await vault.readLesson(ref);
    if (!lesson.ok) throw new Error(lesson.error.message);
    await vault.writeLesson(ref.courseId, {
      ...lesson.value,
      cards: (lesson.value.cards ?? []).map((card) => card.id === "sel" ? {
        ...card, rubric: { ...card.rubric, misconceptions: [{ option: 1, id: "x-y", label: "L" }] },
      } : card),
    });
    const { assessment } = await answerCard(deps, { ...ref, cardId: "sel", option: 1, text: "", elapsedMs: 1000, confidence: "acho" });
    expect(assessment).toMatchObject({ status: "corrigida", mistake: { id: "x-y", label: "L", source: "opcao" } });
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("texto fica pendente e fora da fila, sem chamar o corretor, e o cartão vira respondido", async () => {
    const { vault, deps, gradePending } = await setup();
    const { assessment } = await answerCard(deps, { ...ref, cardId: "txt-a", text: " minha resposta ", elapsedMs: 4000, confidence: "acho" });

    expect(assessment).toMatchObject({ status: "pendente", score: null, answer: { text: "minha resposta" } });
    const state = await vault.readReviewState();
    expect(state.cards["exemplo/01-primeira#txt-a"]).toMatchObject({ pendingAssessmentId: assessment.id, log: [] });
    expect(dueCards(state, now(), new Set())).not.toContain("exemplo/01-primeira#txt-a");
    const review = (await vault.readToday())!.items[0];
    expect(review?.kind === "review" && review.cards.map((c) => c.status)).toEqual(["pending", "answered", "pending"]);
    expect(review?.status).toBe("pending");
    expect(gradePending).not.toHaveBeenCalled();
  });

  it("texto vazio vale 0 pelo core (Again), sem ficar pendente", async () => {
    const { vault, deps } = await setup();
    const { assessment } = await answerCard(deps, { ...ref, cardId: "txt-a", text: "  ", elapsedMs: 4000, confidence: "acho" });
    expect(assessment).toMatchObject({ status: "corrigida", score: 0, gradedBy: { by: "core" } });
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#txt-a"]?.log[0]?.rating).toBe(1);
  });

  it("o último cartão fecha o item e dispara o lote uma vez, sem esperar por ele", async () => {
    const { vault, deps, gradePending } = await setup();
    gradePending.mockImplementation(() => new Promise<void>(() => {}));
    await answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 1000, confidence: "acho" });
    await answerCard(deps, { ...ref, cardId: "txt-a", text: "a", elapsedMs: 1000, confidence: "acho" });
    expect(gradePending).not.toHaveBeenCalled();
    await answerCard(deps, { ...ref, cardId: "txt-b", text: "b", elapsedMs: 1000, confidence: "acho" });

    expect(gradePending).toHaveBeenCalledTimes(1);
    expect((await vault.readToday())!.items[0]?.status).toBe("done");
  });

  it("cartão de aula apagada não segura a correção do dia", async () => {
    const { vault, deps, gradePending } = await setup();
    const session = (await vault.readToday())!;
    const review = session.items.find((item) => item.kind === "review")!;
    const gone = { ...review, id: "review-apagada", lessonRef: { ...ref, lessonId: "09-apagada" } };
    await vault.writeToday({ ...session, items: [...session.items, gone] });
    for (const cardId of ["sel", "txt-a", "txt-b"]) await answerCard(deps, { ...ref, cardId, option: cardId === "sel" ? 2 : undefined, text: "x", elapsedMs: 1, confidence: "acho" });
    expect(gradePending).toHaveBeenCalledTimes(1);
  });

  it("falha do lote em segundo plano só vai para o log", async () => {
    const { deps, gradePending } = await setup();
    const logged = Promise.withResolvers<string>();
    gradePending.mockRejectedValue(new Error("boom"));
    for (const cardId of ["sel", "txt-a", "txt-b"]) await answerCard({ ...deps, log: logged.resolve }, { ...ref, cardId, option: cardId === "sel" ? 2 : undefined, text: "x", elapsedMs: 1, confidence: "acho" });
    await expect(logged.promise).resolves.toBe("gradePending falhou: boom");
  });

  it("reenviar devolve a avaliação gravada sem mexer no agendamento", async () => {
    const { vault, deps } = await setup();
    const first = await answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 1000, confidence: "acho" });
    const second = await answerCard(deps, { ...ref, cardId: "sel", option: 1, text: "", elapsedMs: 9, confidence: "acho" });

    expect(second.assessment).toEqual(first.assessment);
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log).toHaveLength(1);
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it.each([
    { write: "writeReviewState" as const, cardId: "sel", option: 2 },
    { write: "writeReviewState" as const, cardId: "txt-a", option: undefined },
    { write: "writeToday" as const, cardId: "sel", option: 2 },
    { write: "writeToday" as const, cardId: "txt-a", option: undefined },
  ])("reenviar após falha em $write ($cardId) não conta de novo e completa o que faltou", async ({ write, cardId, option }) => {
    const { vault, deps } = await setup();
    const body = { ...ref, cardId, option, text: "x", elapsedMs: 1000, confidence: "acho" as const };
    const broken = { ...vault, [write]: async () => { throw new Error("disco cheio"); } };
    await expect(answerCard({ ...deps, vault: broken }, body)).rejects.toThrow("disco cheio");
    const { assessment } = await answerCard({ ...deps, now: () => new Date(2026, 10, 30, 12, 5) }, body);

    expect(await vault.listAssessments()).toEqual([assessment]);
    const card = (await vault.readReviewState()).cards[`exemplo/01-primeira#${cardId}`];
    if (cardId === "sel") expect(card).toMatchObject({ pendingAssessmentId: null, log: [{ assessmentId: assessment.id }] });
    else expect(card).toMatchObject({ pendingAssessmentId: assessment.id, log: [] });
    const review = (await vault.readToday())!.items[0];
    expect(review?.kind === "review" && review.cards.find((c) => c.id === cardId)?.status).toBe("answered");
  });

  it("reenviar depois da meia-noite devolve a avaliação gravada após ela", async () => {
    const { vault, deps } = await setup();
    const late = { ...deps, now: () => new Date(2026, 11, 1, 0, 6) };
    const body = { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 1000, confidence: "acho" as const };
    const first = await answerCard(late, body);
    await expect(answerCard(late, body)).resolves.toEqual(first);
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it("a consulta traz a régua do que já foi respondido e o que ainda falha desde antes", async () => {
    const { vault, deps } = await setup();
    const body = { ...ref, cardId: "sel", option: 1, text: "", elapsedMs: 1000, confidence: "acho" as const };
    expect(await reviewAssessments({ vault }, ref)).toMatchObject({ rubrics: {}, changes: {} });
    const { assessment } = await answerCard(deps, body);
    const yesterday = { ...assessment, id: "ontem", answeredAt: new Date(2026, 10, 29, 12).toISOString() };
    await vault.saveAssessment(yesterday);
    const view = await reviewAssessments({ vault }, ref);
    expect(Object.keys(view!.rubrics!)).toEqual(["sel"]);
    expect(view!.changes).toMatchObject({ failing: { cardId: "sel", prompt: expect.any(String) } });
  });

  describe("sessão do dia seguinte montada entre a falha e o reenvio", () => {
    const lateNight = () => new Date(2026, 10, 30, 23, 58);
    const nextDay = () => new Date(2026, 11, 1, 0, 5);
    const bodyOf = (cardId: string, option: number | undefined, text = "x") => ({ ...ref, cardId, option, text, elapsedMs: 1000, confidence: "acho" as const });

    async function failThenRollOver(body: ReturnType<typeof bodyOf>, step: "writeReviewState" | "writeToday" = "writeReviewState") {
      const { vault, deps } = await setup();
      const broken = { ...vault, [step]: async () => { throw new Error("disco cheio"); } };
      await expect(answerCard({ ...deps, vault: broken, now: lateNight }, body)).rejects.toThrow("disco cheio");
      await createEnsureToday({ vault, now: nextDay, serialize: createSerialQueue() }).ensure();
      expect((await vault.readToday())?.date).toBe("2026-12-01");
      return { vault, deps: { ...deps, now: nextDay } };
    }

    it.each([["sel", 2], ["txt-a", undefined]] as const)("a mesma resposta (%s) vale uma vez", async (cardId, option) => {
      const { vault, deps } = await failThenRollOver(bodyOf(cardId, option));
      const first = await answerCard(deps, bodyOf(cardId, option));
      const again = await answerCard(deps, bodyOf(cardId, option));
      expect(again).toEqual(first);
      expect(await vault.listAssessments()).toEqual([first.assessment]);
      expect(await reviewAssessments({ vault }, ref)).toMatchObject({ assessments: [first.assessment] });
    });

    it("a mesma resposta já corrigida pelo lote neste dia não conta de novo", async () => {
      const { vault, deps } = await failThenRollOver(bodyOf("txt-a", undefined));
      const [pending] = await vault.listAssessments();
      const graded = { ...pending!, status: "corrigida" as const, score: 100, gradedBy: { by: "grader" as const, model: "m", runId: "r" }, gradedAt: nextDay().toISOString() };
      await vault.saveAssessment(graded);
      const state = await vault.readReviewState();
      const key = "exemplo/01-primeira#txt-a";
      await vault.writeReviewState({ ...state, cards: { ...state.cards, [key]: applyAssessment(state.cards[key]!, graded, nextDay()) } });
      await expect(answerCard(deps, bodyOf("txt-a", undefined))).resolves.toMatchObject({ assessment: { id: graded.id } });
      expect((await vault.readReviewState()).cards[key]?.log).toHaveLength(1);
      expect(await vault.listAssessments()).toHaveLength(1);
    });

    it("a resposta errada que já contou na véspera não conta de novo", async () => {
      const { vault, deps } = await failThenRollOver(bodyOf("sel", 1), "writeToday");
      const [saved] = await vault.listAssessments();
      await expect(answerCard(deps, bodyOf("sel", 1))).resolves.toMatchObject({ assessment: { id: saved!.id } });
      expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log).toHaveLength(1);
      expect(await vault.listAssessments()).toHaveLength(1);
      expect((await vault.readToday())?.items.flatMap((i) => (i.kind === "review" ? i.cards : [])).find((c) => c.id === "sel")?.status).toBe("answered");
    });

    it("uma resposta diferente é nova", async () => {
      const { vault, deps } = await failThenRollOver(bodyOf("sel", 1));
      const { assessment } = await answerCard(deps, bodyOf("sel", 2));
      expect(assessment).toMatchObject({ score: 100, answer: { option: 2 } });
      expect(await vault.listAssessments()).toHaveLength(2);
    });
  });

  it("no mesmo dia, trocar a resposta depois de uma falha ao gravar mantém a primeira", async () => {
    const { vault, deps } = await setup();
    const body = { ...ref, cardId: "sel", option: 1, text: "", elapsedMs: 1000, confidence: "acho" as const };
    const broken = { ...vault, writeToday: async () => { throw new Error("disco cheio"); } };
    await expect(answerCard({ ...deps, vault: broken }, body)).rejects.toThrow("disco cheio");
    await expect(answerCard(deps, { ...body, option: 2 })).resolves.toMatchObject({ assessment: { answer: { option: 1 } } });
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it("a mesma resposta dada na revisão de ontem, já contada, não vale pela de hoje", async () => {
    const { vault, deps } = await setup();
    const body = { ...ref, cardId: "sel", option: 1, text: "", elapsedMs: 1000, confidence: "acho" as const };
    const first = await answerCard(deps, body);
    const nextMorning = () => new Date(2026, 11, 1, 12, 30);
    await createEnsureToday({ vault, now: nextMorning, serialize: createSerialQueue() }).ensure();
    expect(await reviewAssessments({ vault }, ref)).toMatchObject({ assessments: [] });
    const second = await answerCard({ ...deps, now: nextMorning }, body);
    expect(second.assessment.id).not.toBe(first.assessment.id);
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log).toHaveLength(2);
  });

  it("cartão fora da revisão de hoje dá 409, aula inexistente 404 e opção fora do intervalo 400", async () => {
    const { vault, deps } = await setup();
    await expect(answerCard(deps, { ...ref, cardId: "nao-existe", text: "", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 409, code: "conflict" });
    await expect(answerCard(deps, { courseId: "exemplo", lessonId: "02-segunda", cardId: "check", text: "x", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 409 });
    await expect(answerCard(deps, { courseId: "exemplo", lessonId: "09-nada", cardId: "check", text: "x", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 404 });
    await expect(answerCard(deps, { ...ref, cardId: "sel", option: 3, text: "", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 400 });

    await vault.archiveToday();
    await expect(answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 409 });
  });
});

it("aceita as respostas aos cartões de replicação do cofre de exemplo", async () => {
  const { vault, root } = await vaults.make();
  await cp(join(import.meta.dirname, "../../../../scripts/sample-vault"), root, { recursive: true });
  const sampleRef = { courseId: "sistemas-distribuidos", lessonId: "04-replicacao" };
  const progress = await vault.readProgress();
  await vault.writeProgress({
    ...progress,
    lessons: { ...progress.lessons, "sistemas-distribuidos/04-replicacao": { completedAt: now().toISOString() } },
  });

  const log = () => {};
  await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
  const today = await vault.readToday();
  const review = today?.items.find((item) => item.kind === "review" && item.lessonRef.courseId === sampleRef.courseId && item.lessonRef.lessonId === sampleRef.lessonId);
  if (review?.kind !== "review") throw new Error("A revisão de replicação não foi gerada.");
  expect(review.cards.map((card) => card.id)).toEqual(["c1", "c2", "c3"]);
  const deps = { vault, now, gradePending: async () => {}, log };
  for (const card of review.cards) {
    const answer = { ...sampleRef, cardId: card.id, elapsedMs: 1000, confidence: "acho" as const };
    const result = await answerCard(deps, { ...answer, ...(card.kind === "selecao" ? { option: 2, text: "" } : { text: "Resposta fictícia." }) });
    expect(result.assessment.status).toBe(card.kind === "selecao" ? "corrigida" : "pendente");
  }
});
