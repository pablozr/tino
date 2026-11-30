import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { SessionDraft } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createEnsureToday } from "./ensure-today.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

const now = () => new Date(2026, 10, 30, 12, 0, 0);
const goodDraft: SessionDraft = {
  rationale: "Revisar e avançar.",
  items: [
    { kind: "recall", lessonRef: { courseId: "exemplo", lessonId: "01-primeira" }, question: "O que é Primeira?", answer: "É Primeira." },
    { kind: "lesson", lessonRef: { courseId: "exemplo", lessonId: "02-segunda" } },
  ],
};

describe("createEnsureToday", () => {
  it("sem perfil grava a sessão de reserva como skipped e não chama o orientador", async () => {
    const { vault, root } = await vaults.make();
    await rm(join(root, "perfil.md"));
    const tutor = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor, now, log: () => {} }).ensure();

    const session = await vault.readToday();
    expect(session?.source).toBe("fallback");
    expect(session?.generation.state).toBe("skipped");
    expect(session?.items.map((i) => i.id)).toEqual(["recall-1", "lesson-1"]);
    expect(tutor.sessionCalls).toBe(0);
  });

  it("com perfil gera a sessão do agente, uma vez só mesmo com chamadas simultâneas", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ session: goodDraft });
    const ensureToday = createEnsureToday({ vault, tutor, now, log: () => {} });
    await Promise.all([ensureToday.ensure(), ensureToday.ensure()]);

    const session = await vault.readToday();
    expect(session).toMatchObject({ source: "agent", rationale: "Revisar e avançar.", generation: { state: "done", errorKind: null } });
    expect(session?.generation.attemptedAt).not.toBeNull();
    expect(tutor.sessionCalls).toBe(1);
    await ensureToday.ensure();
    expect(tutor.sessionCalls).toBe(1);
  });

  it("falha do orientador deixa a reserva com aviso e o tipo do erro", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ session: { error: "limit" } });
    await createEnsureToday({ vault, tutor, now, log: () => {} }).ensure();

    const session = await vault.readToday();
    expect(session).toMatchObject({ source: "fallback", notice: expect.stringContaining("limite do plano"), generation: { state: "failed", errorKind: "limit" } });
    expect(session?.items).toHaveLength(2);
  });

  it("rascunho com aula inexistente vira failed/invalid", async () => {
    const { vault } = await vaults.make();
    const bad: SessionDraft = { rationale: "x", items: [{ kind: "lesson", lessonRef: { courseId: "exemplo", lessonId: "03-terceira" } }] };
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: bad }), now, log: () => {} }).ensure();
    expect((await vault.readToday())?.generation).toMatchObject({ state: "failed", errorKind: "invalid" });
  });

  it("não troca a sessão quando já há item concluído", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {} }).ensure();
    const session = (await vault.readToday())!;
    await vault.writeToday({
      ...session,
      generation: { ...session.generation, state: "skipped" },
      items: session.items.map((i, n) => (n === 0 ? { ...i, status: "done" as const } : i)),
    });
    const good = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor: good, now, log: () => {} }).ensure();

    const after = await vault.readToday();
    expect(good.sessionCalls).toBe(1);
    expect(after?.source).toBe("fallback");
    expect(after?.generation.state).toBe("failed");
    expect(after?.items[0]?.status).toBe("done");
  });

  it("running antigo (mais de 5 min) vira failed/timeout sem nova tentativa", async () => {
    const { vault } = await vaults.make();
    const tutor = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {} }).ensure();
    const session = (await vault.readToday())!;
    const attemptedAt = new Date(2026, 10, 30, 11, 50, 0).toISOString();
    await vault.writeToday({ ...session, generation: { state: "running", attemptedAt, finishedAt: null, errorKind: null } });

    await createEnsureToday({ vault, tutor, now, log: () => {} }).ensure();
    expect((await vault.readToday())?.generation).toMatchObject({ state: "failed", errorKind: "timeout" });
    expect(tutor.sessionCalls).toBe(0);
  });

  it("running recente fica como está", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {} }).ensure();
    const session = (await vault.readToday())!;
    const attemptedAt = new Date(2026, 10, 30, 11, 58, 0).toISOString();
    await vault.writeToday({ ...session, generation: { state: "running", attemptedAt, finishedAt: null, errorKind: null } });

    const tutor = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor, now, log: () => {} }).ensure();
    expect((await vault.readToday())?.generation.state).toBe("running");
    expect(tutor.sessionCalls).toBe(0);
  });

  it("quando o perfil aparece, uma sessão skipped roda uma geração", async () => {
    const { vault, root } = await vaults.make();
    const profile = (await vault.readProfile())!;
    await rm(join(root, "perfil.md"));
    const tutor = createScriptedTutor({ session: goodDraft });
    const ensureToday = createEnsureToday({ vault, tutor, now, log: () => {} });
    await ensureToday.ensure();
    expect(tutor.sessionCalls).toBe(0);

    await vault.writeProfile(profile);
    await ensureToday.ensure();
    await ensureToday.ensure();
    expect(tutor.sessionCalls).toBe(1);
    expect((await vault.readToday())?.source).toBe("agent");
  });

  it("arquiva a sessão de outro dia e cria a de hoje", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: goodDraft }), now: () => new Date(2026, 10, 29, 12), log: () => {} }).ensure();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: goodDraft }), now, log: () => {} }).ensure();

    expect((await vault.readToday())?.date).toBe("2026-11-30");
    expect((await vault.listSessions("2026-11-29")).map((s) => s.date)).toContain("2026-11-29");
  });
});
