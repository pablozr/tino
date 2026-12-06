import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createScriptedGrader } from "../testing/scripted-grader.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { refreshProfileAssessments } from "./refresh-profile-assessments.ts";
import { submitExercise } from "./submit-exercise.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
const explicar = { courseId: "exemplo", lessonId: "02-segunda" };

describe("refreshProfileAssessments", () => {
  it("anexa a seção ao perfil existente depois de uma correção, sem mexer no resto", async () => {
    const { vault } = await vaults.make();
    const before = (await vault.readProfile())!;
    await submitExercise({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now, serialize: createSerialQueue() }, explicar, { text: "não sei", elapsedMs: 5, confidence: "acho" });

    const profile = (await vault.readProfile())!;
    expect(profile.body.startsWith(before.body)).toBe(true);
    expect(profile.body).toContain("<!-- tino:avaliacoes:inicio -->");
    expect(profile.body).toContain("### Frágeis\n- exemplo — domínio 0 (média 0, 1 avaliação)");
    expect(profile.updatedAt).toBe(before.updatedAt);
  });

  it("não reescreve o perfil quando nada mudou", async () => {
    const { vault } = await vaults.make();
    await submitExercise({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now, serialize: createSerialQueue() }, explicar, { text: "não sei", elapsedMs: 5, confidence: "acho" });
    const writes: string[] = [];
    const spy = { ...vault, writeProfile: async (p: Parameters<typeof vault.writeProfile>[0]) => void writes.push(p.body) };
    await refreshProfileAssessments(spy, now());
    expect(writes).toEqual([]);
  });

  it("não cria o perfil quando ele não existe", async () => {
    const { vault, root } = await vaults.make();
    await rm(join(root, "perfil.md"));
    await submitExercise({ vault, grader: createScriptedGrader({ verdict: "nao_atendido" }), now, serialize: createSerialQueue() }, explicar, { text: "não sei", elapsedMs: 5, confidence: "acho" });
    expect(await vault.readProfile()).toBeNull();
  });
});
