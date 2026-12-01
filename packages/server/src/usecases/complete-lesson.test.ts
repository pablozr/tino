import { afterEach, describe, expect, it } from "vitest";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { completeLesson } from "./complete-lesson.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "./ensure-today.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
const ref = { courseId: "exemplo", lessonId: "02-segunda" };

describe("completeLesson", () => {
  it("grava o progresso e marca só o item de aula da sessão", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({}), now, log: () => {}, serialize: createSerialQueue() }).ensure();
    await completeLesson({ vault, now }, ref);

    expect((await vault.readProgress()).lessons["exemplo/02-segunda"]).toBeDefined();
    const items = (await vault.readToday())!.items;
    expect(items.find((i) => i.kind === "lesson")?.status).toBe("done");
    expect(items.find((i) => i.kind === "review")?.status).toBe("pending");
  });

  it("é idempotente e funciona sem sessão do dia", async () => {
    const { vault } = await vaults.make();
    await completeLesson({ vault, now }, ref);
    const first = (await vault.readProgress()).lessons["exemplo/02-segunda"];
    await completeLesson({ vault, now: () => new Date(2026, 10, 30, 13) }, ref);
    expect((await vault.readProgress()).lessons["exemplo/02-segunda"]).toEqual(first);
    expect(await vault.readToday()).toBeNull();
  });

  it("semeia os cartões novos da aula sem reajustar os que já existem", async () => {
    const { vault } = await vaults.make();
    await completeLesson({ vault, now }, ref);
    const seeded = (await vault.readReviewState()).cards["exemplo/02-segunda#check"];
    expect(seeded?.log).toEqual([]);
    expect(seeded?.fsrs.due).toBe(now().toISOString());

    await completeLesson({ vault, now: () => new Date(2026, 10, 30, 13) }, ref);
    expect((await vault.readReviewState()).cards["exemplo/02-segunda#check"]).toEqual(seeded);
  });
});
