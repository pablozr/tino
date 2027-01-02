import { askedIn, formatLessonMarkdown } from "@tino/core";
import type { LessonStep, StepMove } from "@tino/core";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sampleLesson, sampleSteps } from "../../../core/src/lesson/lesson.test-data.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { recordStepAnswer } from "./answer-step.ts";

const vaults = createTempVaults();
const ref = { courseId: "exemplo", lessonId: "03-passos" };
// No primeiro passo a checagem certa é a 2; no segundo passo não há palpite.
const [first, second] = sampleSteps() as [LessonStep, LessonStep];
let made: Awaited<ReturnType<typeof vaults.make>>;
let clock = 0;
let deps: Parameters<typeof recordStepAnswer>[0];

const writeLesson = (steps: LessonStep[]) => writeFile(join(made.root, "cursos/exemplo/03-passos.md"), formatLessonMarkdown(sampleLesson({ id: "03-passos", steps })));
const answer = (step: LessonStep, move: StepMove) => recordStepAnswer(deps, ref, { stepId: step.id, asked: askedIn(step), move });
const file = () => readFile(join(made.root, "passos.json"), "utf-8").catch(() => null);

beforeEach(async () => {
  made = await vaults.make();
  clock = 0;
  deps = { vault: made.vault, now: () => new Date(Date.UTC(2026, 10, 30, 9, clock++)), serialize: createSerialQueue() };
  await writeLesson([first, second]);
});
afterEach(() => vaults.cleanup());

describe("recordStepAnswer", () => {
  it("guarda cada resposta com a data e a pergunta respondida, sem dizer se acertou", async () => {
    await answer(first, { kind: "predict", option: 3 });
    await answer(first, { kind: "check", option: 1 });
    expect(await answer(first, { kind: "second", option: 3 })).toEqual({ prediction: 3, check: 1, second: 3 });
    expect((await made.vault.readStepAnswers()).lessons).toEqual({
      "exemplo/03-passos": {
        [first.id]: {
          asked: askedIn(first), prediction: 3, check: 1, second: 3,
          at: { prediction: "2026-11-30T09:00:00.000Z", check: "2026-11-30T09:01:00.000Z", second: "2026-11-30T09:02:00.000Z" },
        },
      },
    });
  });

  it("a primeira resposta vale: repetir, com a mesma opção ou com outra, não muda o arquivo", async () => {
    await answer(second, { kind: "check", option: 2 });
    const before = await file();
    expect(await answer(second, { kind: "check", option: 2 })).toEqual({ check: 2 });
    expect(await answer(second, { kind: "check", option: 1 })).toEqual({ check: 2 });
    expect(await file()).toBe(before);
  });

  it("dois pedidos ao mesmo tempo passam pela fila: nenhum apaga o outro", async () => {
    await Promise.all([answer(first, { kind: "skipPrediction" }), answer(second, { kind: "check", option: 1 }), answer(second, { kind: "check", option: 3 })]);
    const saved = (await made.vault.readStepAnswers()).lessons["exemplo/03-passos"];
    expect(saved).toMatchObject({ [first.id]: { prediction: "skipped" }, [second.id]: { check: 1 } });
  });

  it("recusa o que a aula não deixa responder, sem gravar nada", async () => {
    await expect(answer(first, { kind: "check", option: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(answer(second, { kind: "predict", option: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(answer(second, { kind: "second", option: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(answer({ ...first, id: "nao-existe" }, { kind: "check", option: 1 })).rejects.toMatchObject({ status: 404 });
    expect(await file()).toBeNull();
  });

  it("recusa o segundo caso de quem acertou a checagem", async () => {
    await answer(second, { kind: "check", option: 1 });
    await expect(answer(second, { kind: "second", option: 1 })).rejects.toMatchObject({ status: 400 });
  });

  it("aula corrigida depois da resposta: a tela velha é recusada, e a pergunta nova começa do zero", async () => {
    await answer(second, { kind: "check", option: 2 });
    const changed = { ...second, check: { ...second.check, question: "Outra pergunta?" } };
    await writeLesson([first, changed]);
    await expect(answer(second, { kind: "second", option: 1 })).rejects.toMatchObject({ status: 409 });
    expect(await answer(changed, { kind: "check", option: 1 })).toEqual({ check: 1 });
  });
});
