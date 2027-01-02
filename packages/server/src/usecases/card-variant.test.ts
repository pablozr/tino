import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AnswerCardRequest, Card, ReviewItem, VaultPort } from "@tino/core";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createMemoryVault } from "../../../agent/src/testing/memory-vault.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createFakeIndex } from "../testing/fake-index.ts";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { answerCard } from "./answer-card.ts";
import { createEnsureToday } from "./ensure-today.ts";
import { createGradePending } from "./grade-pending.ts";
import { reviewAssessments } from "./review-assessments.ts";
import { buildTodayView } from "./today-view.ts";

const vaults = createTempVaults();
afterAll(() => vaults.cleanup());

const ref = { courseId: "exemplo", lessonId: "01-primeira" };
// Na original a certa é a 2; no caso novo é a 1, e a 2 tem outro erro declarado.
const cards = `cards:
  - id: sel
    kind: selecao
    prompt: Pergunta original?
    options: [Uma, Duas]
    rubric:
      expectedOption: 2
      criteria: [Critério original]
      misconceptions: [{ option: 1, id: erro-original, label: Erro original }]
    variant:
      prompt: Caso novo?
      options: [Três, Quatro, Cinco]
      rubric:
        expectedOption: 1
        criteria: [Critério novo]
        misconceptions: [{ option: 2, id: erro-novo, label: Erro novo }]
  - id: txt
    kind: texto
    prompt: Explique o original.
    rubric:
      criteria: [Cita o original]
    variant:
      prompt: Explique o caso novo.
      rubric:
        criteria: [Cita o caso novo]
  - id: so-uma
    kind: texto
    prompt: Sem outra forma.
    rubric:
      criteria: [Cita a única]
`;
const original = { prompt: "Pergunta original?", options: ["Uma", "Duas"] };
const novo = { prompt: "Caso novo?", options: ["Três", "Quatro", "Cinco"] };

/** Os dias ficam longe um do outro: todo cartão já respondido volta a vencer. */
const day = (n: number) => () => new Date(2027 + n * 5, 0, 10, 12);

async function readSeed() {
  const { vault, root } = await vaults.make();
  const file = join(root, "cursos", "exemplo", "01-primeira.md");
  await writeFile(file, (await readFile(file, "utf-8")).replace("check:", `${cards}check:`));
  const [lesson, course, profile, plan, progress] = await Promise.all([vault.readLesson(ref), vault.readCourse(ref.courseId), vault.readProfile(), vault.readPlan(), vault.readProgress()]);
  if (!lesson.ok || !course.ok || !profile || !plan) throw new Error("Cofre de teste incompleto.");
  return { lessons: [{ courseId: ref.courseId, lesson: lesson.value }], courses: [course.value], profile, plan, progress };
}

let seed: Awaited<ReturnType<typeof readSeed>>;
beforeAll(async () => { seed = await readSeed(); });

async function setup() {
  const { progress, ...initial } = structuredClone(seed);
  const { vault } = createMemoryVault(initial);
  await vault.writeProgress(progress);
  const { lesson } = initial.lessons[0]!;
  const edit = (cardId: string, change: (card: Card) => Card) =>
    vault.writeLesson(ref.courseId, { ...lesson, cards: lesson.cards!.map((card) => (card.id === cardId ? change(card) : card)) });
  return { vault, edit };
}

async function open(vault: VaultPort, now: () => Date) {
  await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
  const review = (await vault.readToday())!.items.find((i): i is ReviewItem => i.kind === "review")!;
  return Object.fromEntries(review.cards.map((card) => [card.id, card]));
}

const send = (vault: VaultPort, now: () => Date, body: Partial<AnswerCardRequest> & { cardId: string }) =>
  answerCard({ vault, now, gradePending: async () => {}, log: () => {} }, { ...ref, text: "", elapsedMs: 1000, confidence: "acho", ...body });

it("alterna a original e o caso novo pelo histórico, e errar também leva à outra forma", async () => {
  const { vault } = await setup();
  const seen: string[] = [];
  for (const [n, option] of [2, 1, 1, 2].entries()) {
    const { sel } = await open(vault, day(n));
    const again = await open(vault, day(n));
    expect(again["sel"]).toEqual(sel);
    seen.push(sel!.prompt);
    await send(vault, day(n), { cardId: "sel", option, question: sel });
  }
  // Acertou, acertou, errou a original (1) e errou o caso novo (2).
  expect(seen).toEqual(["Pergunta original?", "Caso novo?", "Pergunta original?", "Caso novo?"]);
  expect((await vault.listAssessments()).map((a) => [a.score, a.variant, a.mistake?.id])).toEqual([
    [100, undefined, undefined], [100, true, undefined], [0, undefined, "erro-original"], [0, true, "erro-novo"],
  ]);
  expect(Object.keys((await vault.readReviewState()).cards)).toEqual(["exemplo/01-primeira#sel", "exemplo/01-primeira#txt", "exemplo/01-primeira#so-uma"]);
  expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log).toHaveLength(4);
});

it("seleção devolve a régua da forma respondida, também ao reenviar, e valida as opções dela", async () => {
  const { vault } = await setup();
  await open(vault, day(0));
  expect((await send(vault, day(0), { cardId: "sel", option: 2, question: original })).rubric).toMatchObject({ expectedOption: 2, criteria: ["Critério original"] });
  await open(vault, day(1));
  await expect(send(vault, day(1), { cardId: "sel", option: 4, question: novo })).rejects.toMatchObject({ status: 400 });
  const first = await send(vault, day(1), { cardId: "sel", option: 3, question: novo });
  expect(first).toMatchObject({ assessment: { score: 0, option: { chosen: 3, expected: 1 } }, rubric: { expectedOption: 1, criteria: ["Critério novo"] } });
  expect(await send(vault, day(1), { cardId: "sel", option: 3, question: novo })).toEqual(first);
  expect((await reviewAssessments({ vault }, ref)).rubrics?.["sel"]).toMatchObject({ expectedOption: 1, criteria: ["Critério novo"] });
});

it("texto vai ao corretor com a pergunta e os critérios da forma respondida", async () => {
  const { vault } = await setup();
  const grader = createScriptedGrader({ verdict: "atendido" });
  for (const n of [0, 1]) {
    const { txt, "so-uma": single } = await open(vault, day(n));
    await send(vault, day(n), { cardId: "txt", text: `resposta ${n}`, question: txt });
    await send(vault, day(n), { cardId: "so-uma", text: `única ${n}`, question: single });
    await createGradePending({ vault, grader, now: day(n), serialize: createSerialQueue() })();
  }
  const single = { prompt: "Sem outra forma.", criteria: ["Cita a única"] };
  expect(grader.calls).toMatchObject([
    [{ prompt: "Explique o original.", criteria: ["Cita o original"], answer: "resposta 0" }, { ...single, answer: "única 0" }],
    [{ prompt: "Explique o caso novo.", criteria: ["Cita o caso novo"], answer: "resposta 1" }, { ...single, answer: "única 1" }],
  ]);
  expect(grader.knownCalls[0]?.map((m) => m.id)).toEqual(["erro-novo", "erro-original"]);
  expect((await vault.listAssessments()).map((a) => a.variant)).toEqual([undefined, undefined, true, undefined]);
});

it("texto do caso novo não é corrigido pela original se o caso novo sair da aula", async () => {
  const { vault, edit } = await setup();
  await open(vault, day(0));
  await send(vault, day(0), { cardId: "txt" });
  const { txt } = await open(vault, day(1));
  await send(vault, day(1), { cardId: "txt", text: "resposta", question: txt });
  await edit("txt", ({ variant: _variant, ...card }) => card);
  const grader = createScriptedGrader({ verdict: "atendido" });
  await createGradePending({ vault, grader, now: day(1), serialize: createSerialQueue() })();
  expect(grader.calls).toEqual([]);

  // A resposta fica guardada, mas não prende o cartão nem conta como correção por vir.
  expect((await vault.readReviewState()).cards["exemplo/01-primeira#txt"]?.pendingAssessmentId).toBeTruthy();
  expect((await buildTodayView({ vault, index: createFakeIndex(), now: day(1) })).ungraded).toBe(0);
  expect((await open(vault, day(2)))["txt"]).toMatchObject({ prompt: "Explique o original.", status: "pending" });
  expect(await vault.listAssessments()).toHaveLength(2);
});

it("resposta pendente que o corretor ainda consegue ler continua à espera dele", async () => {
  const { vault } = await setup();
  await open(vault, day(0));
  await send(vault, day(0), { cardId: "txt", text: "resposta" });
  await open(vault, day(1));
  expect((await vault.readReviewState()).cards["exemplo/01-primeira#txt"]?.pendingAssessmentId).toBeTruthy();
});

it("o fechamento da semana cita a pergunta que ele errou, não a original", async () => {
  const { vault } = await setup();
  const at = (d: number) => () => new Date(2026, 10, d, 12);
  await vault.writeRoutine({ version: 1, days: [{ weekday: 2, cue: "Depois do jantar", time: "19:30", minutes: 40 }], slack: 0, closedWeek: null }, null);
  await open(vault, at(20));
  await send(vault, at(20), { cardId: "sel", option: 1, question: original });
  const { sel } = await open(vault, at(24));
  expect(sel).toMatchObject(novo);
  await send(vault, at(24), { cardId: "sel", option: 2, question: novo });
  const { weekClosing } = await buildTodayView({ vault, index: createFakeIndex(), now: at(30) });
  expect(weekClosing?.failing).toMatchObject({ cardId: "sel", prompt: "Caso novo?" });
});

it("aba velha, ou sem dizer a pergunta, é recusada sem gravar nada", async () => {
  const { vault } = await setup();
  await open(vault, day(0));
  await expect(send(vault, day(0), { cardId: "sel", option: 2, question: novo })).rejects.toMatchObject({ status: 409 });
  await send(vault, day(0), { cardId: "sel", option: 2 });

  await open(vault, day(1));
  const state = await vault.readReviewState();
  for (const question of [original, undefined, { ...novo, options: ["Três", "Quatro"] }]) {
    await expect(send(vault, day(1), { cardId: "sel", option: 2, question })).rejects.toMatchObject({ status: 409, code: "conflict" });
  }
  expect(await vault.listAssessments()).toHaveLength(1);
  expect(await vault.readReviewState()).toEqual(state);
  await send(vault, day(1), { cardId: "sel", option: 1, question: novo });
  // Já respondido na outra forma: a correção do caso novo não pode aparecer sobre a original.
  await expect(send(vault, day(1), { cardId: "sel", option: 2, question: original })).rejects.toMatchObject({ status: 409 });
});

it("reenvio da véspera vale a forma que ele respondeu, e o cartão do dia passa a mostrá-la", async () => {
  const { vault } = await setup();
  const late = () => new Date(2027, 0, 10, 23, 58);
  const nextDay = () => new Date(2027, 0, 11, 0, 5);
  await open(vault, late);
  const broken = { ...vault, writeReviewState: async () => { throw new Error("disco cheio"); } };
  await expect(send(broken, late, { cardId: "sel", option: 2, question: original })).rejects.toThrow("disco cheio");
  expect((await open(vault, nextDay))["sel"]).toMatchObject(novo);

  const { assessment, rubric } = await send(vault, nextDay, { cardId: "sel", option: 2, question: original });
  expect(rubric.expectedOption).toBe(2);
  expect(await vault.listAssessments()).toEqual([assessment]);
  expect((await open(vault, nextDay))["sel"]).toMatchObject({ ...original, status: "answered" });
});

it("resposta da sessão de ontem dada depois da meia-noite não responde a outra forma de hoje", async () => {
  const { vault } = await setup();
  await open(vault, () => new Date(2027, 0, 10, 23, 50));
  const nextDay = () => new Date(2027, 0, 11, 0, 5);
  const broken = { ...vault, writeReviewState: async () => { throw new Error("disco cheio"); } };
  await expect(send(broken, nextDay, { cardId: "sel", option: 1, question: original })).rejects.toThrow("disco cheio");
  const { sel } = await open(vault, nextDay);
  expect(sel).toMatchObject(novo);
  expect((await reviewAssessments({ vault }, ref)).assessments).toEqual([]);
  expect((await send(vault, nextDay, { cardId: "sel", option: 1, question: novo })).assessment).toMatchObject({ score: 100, variant: true });
});

it("caso novo com o texto corrigido no meio do dia segue com a régua dele", async () => {
  const { vault, edit } = await setup();
  await open(vault, day(0));
  await send(vault, day(0), { cardId: "sel", option: 2, question: original });
  await open(vault, day(1));
  await edit("sel", (card) => ({ ...card, variant: { ...card.variant!, prompt: "Caso novo, e agora?" } }));
  expect(await send(vault, day(1), { cardId: "sel", option: 1, question: novo })).toMatchObject({ assessment: { score: 100, variant: true }, rubric: { expectedOption: 1 } });
  expect((await reviewAssessments({ vault }, ref)).rubrics?.["sel"]).toMatchObject({ criteria: ["Critério novo"] });
});
