// O passo errado duas vezes, no dia seguinte: a sessão montada e o que o Agora propõe.
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { askedIn, formatLessonMarkdown, newReviewCard } from "@tino/core";
import type { Assessment, VaultPort } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { sampleCards, sampleLesson, sampleSteps } from "../../../core/src/lesson/lesson.test-data.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createFakeIndex } from "../testing/fake-index.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createEnsureToday } from "./ensure-today.ts";
import { buildTodayView } from "./today-view.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

const now = () => new Date(2026, 10, 30, 12);
const yesterday = new Date(2026, 10, 29, 20).toISOString();
const step = sampleSteps()[0]!;
const lesson = sampleLesson({ id: "01-primeira", title: "Primeira", steps: sampleSteps(), cards: sampleCards() });
const ref = { courseId: "exemplo", lessonId: "01-primeira" };

/** A aula foi feita ontem e o exercício saiu certo: os cartões só vencem daqui a uma semana. */
async function make(second: number | null) {
  const { vault, root } = await vaults.make();
  const file = join(root, "cursos", "exemplo", "01-primeira.md");
  await writeFile(file, formatLessonMarkdown(lesson));
  const card = newReviewCard("texto", new Date(2026, 11, 6, 12));
  await vault.writeReviewState({ version: 1, cards: Object.fromEntries(sampleCards().map(({ id }) => [`exemplo/01-primeira#${id}`, card])) });
  if (second !== null) {
    await vault.writeStepAnswers({ version: 1, lessons: { "exemplo/01-primeira": { [step.id]: { asked: askedIn(step), check: 1, second, at: { check: yesterday, second: yesterday } } } } });
  }
  return { vault, file };
}

async function open(vault: VaultPort) {
  await createEnsureToday({ vault, now, serialize: createSerialQueue() }).ensure();
  const { nextStep, nextReview } = await buildTodayView({ vault, index: createFakeIndex(), now });
  const reviewed = (await vault.readToday())?.items.flatMap((item) => (item.kind === "review" ? item.cards.map((card) => card.id) : [])) ?? [];
  return { reviewed, next: nextStep?.now, nextReview };
}

const answered = (day: number): Assessment => {
  const at = new Date(2026, 10, day, 21).toISOString();
  return { id: `a@${at}`, item: { target: "exercise", ...ref }, answer: { option: 2, text: "" }, answeredAt: at, elapsedMs: null, status: "corrigida", score: 100, option: null, criteria: [], gradedBy: { by: "core" }, gradedAt: at };
};

describe("passo errado duas vezes, no dia seguinte", () => {
  it("traz um cartão da mesma aula antes de vencer, e o Agora diz por quê", async () => {
    const { vault } = await make(1);
    await vault.saveAssessment(answered(29));
    const { reviewed, next } = await open(vault);
    expect(reviewed).toHaveLength(1);
    expect(next).toMatchObject({ kind: "review", lessons: [{ lessonRef: ref, cards: 1 }], reason: { due: 0, early: 1, fragilePart: step.title } });
  });

  it("acertar o segundo caso, ou um cofre sem passos.json, não muda o dia", async () => {
    for (const second of [3, null]) {
      const { reviewed, next, nextReview } = await open((await make(second)).vault);
      expect(reviewed).toEqual([]);
      expect(next).toMatchObject({ kind: "start_lesson", lessonRef: { lessonId: "02-segunda" } });
      expect(nextReview).toEqual({ date: "2026-12-06", cards: 3 });
    }
  });

  it("o acerto dado em outro dia encerra", async () => {
    const { vault } = await make(1);
    await vault.saveAssessment(answered(30));
    expect((await open(vault)).reviewed).toEqual([]);
  });

  it("aula corrigida com pergunta nova: a resposta velha não traz cartão", async () => {
    const { vault, file } = await make(1);
    await writeFile(file, formatLessonMarkdown({ ...lesson, steps: [{ ...step, secondCase: { ...step.secondCase, question: "Outra pergunta?" } }] }));
    expect((await open(vault)).reviewed).toEqual([]);
  });

  it("curso arquivado ou apagado fica fora", async () => {
    const archived = await make(1);
    await archived.vault.writeStudies({ version: 1, archived: ["exemplo"] });
    expect(await open(archived.vault)).toMatchObject({ reviewed: [], next: { kind: "choose_direction" } });

    const deleted = await make(1);
    await rm(join(deleted.file, ".."), { recursive: true });
    expect(await open(deleted.vault)).toMatchObject({ reviewed: [], next: { kind: "choose_direction" } });
  });
});
