import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { assessmentId, reviewCardKey, seedCards } from "@tino/core";
import type { Assessment, Confidence, GraderPort } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createGradePending } from "./grade-pending.ts";
import { submitExercise } from "./submit-exercise.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
const ref = { courseId: "exemplo", lessonId: "01-primeira" };

const cards = [1, 2, 3]
  .map((n) => `  - id: txt-${n}\n    kind: texto\n    prompt: Explique ${n}.\n    rubric:\n      criteria:\n        - Cita ${n}`)
  .join("\n");

/** A aula 01 com três cartões de texto já respondidos, aguardando correção. */
async function setup(confidence: Confidence | null = "acho") {
  const { vault, root } = await vaults.make();
  const file = join(root, "cursos", "exemplo", "01-primeira.md");
  await writeFile(file, (await readFile(file, "utf-8")).replace("check:", `cards:\n${cards}\ncheck:`));
  const lesson = await vault.readLesson(ref);
  if (!lesson.ok) throw new Error(lesson.error.message);
  const at = now();
  const state = seedCards(await vault.readReviewState(), lesson.value, ref.courseId, null, at);
  for (const n of [1, 2, 3]) {
    const cardId = "txt-" + n;
    const item = { target: "card" as const, ...ref, cardId };
    const answeredAt = at.toISOString();
    const id = assessmentId(item, answeredAt);
    await vault.saveAssessment({
      id,
      item,
      answer: { text: "resposta " + n, ...(confidence === null ? {} : { confidence }) },
      answeredAt,
      elapsedMs: 1000,
      status: "pendente",
      score: null,
      option: null,
      criteria: [],
      gradedBy: null,
      gradedAt: null,
    });
    state.cards[reviewCardKey(ref, cardId)]!.pendingAssessmentId = id;
  }
  await vault.writeReviewState(state);
  return vault;
}

describe("gradePending", () => {
  it("corrige o lote, aplica o rating com o tempo gravado e devolve os cartões à fila", async () => {
    const vault = await setup();
    const grader = createScriptedGrader({ verdict: "atendido" });
    await createGradePending({ vault, grader, now, serialize: createSerialQueue() })();

    expect(grader.calls).toHaveLength(1);
    expect(grader.calls[0]).toHaveLength(3);
    const assessments = await vault.listAssessments();
    expect(assessments.every((a) => a.status === "corrigida" && a.score === 100 && a.gradedBy?.by === "grader")).toBe(true);
    const state = await vault.readReviewState();
    for (const n of [1, 2, 3]) {
      const card = state.cards[`exemplo/01-primeira#txt-${n}`];
      expect(card?.pendingAssessmentId).toBeNull();
      expect(card?.log).toMatchObject([{ rating: 4 }]);
    }
  });

  it("corrigido dias depois, o cartão conta a partir do dia da resposta", async () => {
    const vault = await setup();
    const later = () => new Date(2026, 11, 10, 12);
    await createGradePending({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now: later, serialize: createSerialQueue() })();
    const card = (await vault.readReviewState()).cards["exemplo/01-primeira#txt-1"];
    expect(card?.log[0]?.at).toBe(now().toISOString());
    expect(card?.fsrs.lastReview).toBe(now().toISOString());
    expect((await vault.listAssessments())[0]?.gradedAt).toBe(later().toISOString());
  });

  it("cartão de texto marcado como chute e corrigido como atendido volta como Hard", async () => {
    const vault = await setup("chute");
    await createGradePending({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() })();
    const state = await vault.readReviewState();
    for (const n of [1, 2, 3]) expect(state.cards[`exemplo/01-primeira#txt-${n}`]?.log).toMatchObject([{ rating: 2 }]);
  });

  it("avaliação antiga, sem certeza, é corrigida sem limite no rating", async () => {
    const vault = await setup(null);
    await createGradePending({ vault, grader: createScriptedGrader({ verdict: "atendido" }), now, serialize: createSerialQueue() })();
    const state = await vault.readReviewState();
    for (const n of [1, 2, 3]) expect(state.cards[`exemplo/01-primeira#txt-${n}`]?.log).toMatchObject([{ rating: 4 }]);
  });

  it("grava o padrão de erro do corretor nos cartões de texto corrigidos abaixo de certo", async () => {
    const vault = await setup();
    const grader = createScriptedGrader({ verdict: "parcial" }, { id: "x-y", label: "L" });
    await createGradePending({ vault, grader, now, serialize: createSerialQueue() })();
    const assessments = await vault.listAssessments();
    expect(assessments).toHaveLength(3);
    expect(assessments.every((a) => a.mistake?.source === "corretor" && a.mistake.id === "x-y")).toBe(true);
    expect(grader.knownCalls[0]).toEqual([]);
  });

  it("um item inválido continua pendente e os outros são corrigidos", async () => {
    const vault = await setup();
    const scripted = createScriptedGrader({ verdict: "parcial" });
    const grader: GraderPort = {
      async grade(input) {
        const out = await scripted.grade(input);
        if (!out.ok) return out;
        const [first, ...rest] = out.value.results;
        return { ok: true, value: { ...out.value, results: [{ id: first!.id, status: "invalid", problems: ["evidência inventada"] }, ...rest] } };
      },
      checkFollowUp: scripted.checkFollowUp,
    };
    await createGradePending({ vault, grader, now, serialize: createSerialQueue() })();

    const assessments = await vault.listAssessments();
    expect(assessments.map((a) => a.status)).toEqual(["pendente", "corrigida", "corrigida"]);
    const state = await vault.readReviewState();
    expect(state.cards["exemplo/01-primeira#txt-1"]).toMatchObject({ pendingAssessmentId: assessments[0]?.id, log: [] });
    expect(state.cards["exemplo/01-primeira#txt-2"]?.log).toMatchObject([{ rating: 2 }]);
  });

  /** 20 avaliações mais antigas que as três do `setup`. */
  async function addOlder(vault: Awaited<ReturnType<typeof setup>>, item: (n: number) => Assessment["item"]) {
    const answeredAt = new Date(2026, 10, 1, 12).toISOString();
    for (let n = 0; n < 20; n++) {
      await vault.saveAssessment({ id: `velha-${n}`, item: item(n), answer: { text: "velha" }, answeredAt, elapsedMs: null, status: "pendente", score: null, option: null, criteria: [], gradedBy: null, gradedAt: null });
    }
  }

  it("avaliações órfãs não ocupam as vagas do lote", async () => {
    const vault = await setup();
    await addOlder(vault, (n) => (n % 2 === 0 ? { target: "card", courseId: "apagado", lessonId: "01-primeira", cardId: "c" } : { target: "card", ...ref, cardId: "removido" }));
    const grader = createScriptedGrader({ verdict: "atendido" });
    await createGradePending({ vault, grader, now, serialize: createSerialQueue() })();

    expect(grader.calls[0]).toHaveLength(3);
    expect((await vault.listAssessments()).filter((a) => a.status === "corrigida")).toHaveLength(3);
  });

  it.each(["item", "lote"] as const)("inválidas repetidas (%s) cedem a vez às seguintes", async (failure) => {
    const vault = await setup();
    await addOlder(vault, () => ({ target: "card", ...ref, cardId: "txt-1" }));
    const scripted = createScriptedGrader({ verdict: "atendido" });
    const grader: GraderPort = {
      async grade(input) {
        if (failure === "lote" && input.items.every((i) => i.id.startsWith("velha-"))) return { ok: false, error: { kind: "invalid", message: "saída ilegível" } };
        const out = await scripted.grade(input);
        if (!out.ok) return out;
        return { ok: true, value: { ...out.value, results: out.value.results.map((r) => (r.id.startsWith("velha-") ? { id: r.id, status: "invalid" as const, problems: ["x"] } : r)) } };
      },
      checkFollowUp: scripted.checkFollowUp,
    };
    const gradePending = createGradePending({ vault, grader, now, serialize: createSerialQueue() });
    await gradePending();
    await gradePending();

    expect((await vault.listAssessments()).filter((a) => a.status === "corrigida")).toHaveLength(3);
  });

  it("sem corretor (auth) nada muda", async () => {
    const vault = await setup();
    const before = { assessments: await vault.listAssessments(), state: await vault.readReviewState() };
    await createGradePending({ vault, grader: createScriptedGrader({ error: "auth" }), now, serialize: createSerialQueue() })();
    expect(await vault.listAssessments()).toEqual(before.assessments);
    expect(await vault.readReviewState()).toEqual(before.state);
  });

  it("não chama o corretor sem pendências e chamadas simultâneas viram uma só", async () => {
    const vault = await setup();
    const grader = createScriptedGrader({ verdict: "atendido" });
    const gradePending = createGradePending({ vault, grader, now, serialize: createSerialQueue() });
    await Promise.all([gradePending(), gradePending()]);
    await gradePending();
    expect(grader.calls).toHaveLength(1);
  });

  it("exercício pendente é corrigido e semeia os cartões da aula com a nota", async () => {
    const { vault } = await vaults.make();
    const explicar = { courseId: "exemplo", lessonId: "02-segunda" };
    await submitExercise({ vault, grader: createScriptedGrader({ error: "auth" }), now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
    expect((await vault.readReviewState()).cards).toEqual({});

    const later = () => new Date(2026, 11, 10, 12);
    await createGradePending({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now: later, serialize: createSerialQueue() })();

    expect((await vault.listAssessments())[0]).toMatchObject({ status: "corrigida", score: 0 });
    expect((await vault.readReviewState()).cards["exemplo/02-segunda#check"]?.log).toMatchObject([{ at: now().toISOString(), rating: 1 }]);
  });

  it("exercício pendente ganha o followUp ao ser corrigido e o cartão vai ao corretor sem withReasoning", async () => {
    const vault = await setup();
    const explicar = { courseId: "exemplo", lessonId: "02-segunda" };
    await submitExercise({ vault, grader: createScriptedGrader({ error: "auth" }), now, serialize: createSerialQueue() }, explicar, { text: "algo", elapsedMs: 5, confidence: "acho" });
    const reasoning = { steps: [{ quote: "algo", gap: "vago" }], question: "Como assim?" };
    const grader = createScriptedGrader({ verdict: "parcial" }, null, { reasoning });
    await createGradePending({ vault, grader, now, serialize: createSerialQueue() })();

    const items = grader.calls[0] ?? [];
    expect(items.filter((i) => i.withReasoning === true)).toHaveLength(1);
    expect(items.filter((i) => i.withReasoning === undefined)).toHaveLength(3);
    const assessments = await vault.listAssessments();
    const exercise = assessments.find((a) => a.item.target === "exercise");
    expect(exercise?.followUp).toEqual(reasoning);
    expect(assessments.filter((a) => a.item.target === "card").every((a) => a.followUp === undefined)).toBe(true);
  });
});
