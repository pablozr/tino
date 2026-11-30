import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { markLessonDone } from "@tino/core";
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
  items: [{ kind: "lesson", lessonRef: { courseId: "exemplo", lessonId: "02-segunda" } }],
};

const fiveCards = Array.from({ length: 5 }, (_, n) => `  - id: c${n + 1}\n    kind: texto\n    prompt: Pergunta ${n + 1}?\n    rubric:\n      criteria:\n        - Responde`).join("\n");

describe("createEnsureToday", () => {
  it("sem perfil grava a sessão de reserva como skipped e não chama o orientador", async () => {
    const { vault, root } = await vaults.make();
    await rm(join(root, "perfil.md"));
    const tutor = createScriptedTutor({ session: goodDraft });
    await createEnsureToday({ vault, tutor, now, log: () => {} }).ensure();

    const session = await vault.readToday();
    expect(session?.source).toBe("fallback");
    expect(session?.generation.state).toBe("skipped");
    expect(session?.items.map((i) => i.id)).toEqual(["review-exemplo-01-primeira", "lesson-1"]);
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

  it("semeia os cartões das aulas concluídas e monta um item de revisão por aula", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {} }).ensure();

    expect(Object.keys((await vault.readReviewState()).cards)).toEqual(["exemplo/01-primeira#check"]);
    const [review] = (await vault.readToday())!.items;
    expect(review).toMatchObject({
      id: "review-exemplo-01-primeira",
      kind: "review",
      title: "Revisão: Primeira",
      minutes: 2,
      status: "pending",
      cards: [{ id: "check", kind: "texto", prompt: "O que é Primeira?", status: "pending" }],
    });
  });

  it("limita a revisão a 10 cartões por dia", async () => {
    const { vault, root } = await vaults.make();
    const first = await readFile(join(root, "cursos", "exemplo", "01-primeira.md"), "utf-8");
    const withCards = first.replace("check:", `cards:\n${fiveCards}\ncheck:`);
    for (const id of ["01-primeira", "02-segunda", "03-terceira"]) await writeFile(join(root, "cursos", "exemplo", `${id}.md`), withCards);
    let progress = await vault.readProgress();
    for (const lessonId of ["02-segunda", "03-terceira"]) progress = markLessonDone(progress, { courseId: "exemplo", lessonId }, "2026-11-03T20:00:00.000Z");
    await vault.writeProgress(progress);

    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {} }).ensure();

    expect(Object.keys((await vault.readReviewState()).cards)).toHaveLength(15);
    const reviews = (await vault.readToday())!.items.filter((i) => i.kind === "review");
    expect(reviews.reduce((sum, i) => sum + (i.kind === "review" ? i.cards.length : 0), 0)).toBe(10);
    expect(reviews.every((i) => i.minutes === (i.kind === "review" ? i.cards.length * 2 : 0))).toBe(true);
  });

  it("aula concluída sem check e sem cartões fica fora da revisão", async () => {
    const { vault, root } = await vaults.make();
    const first = await readFile(join(root, "cursos", "exemplo", "01-primeira.md"), "utf-8");
    await writeFile(join(root, "cursos", "exemplo", "01-primeira.md"), first.replace(/check:\n {2}question:.*\n {2}answer:.*\n/, ""));
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {} }).ensure();

    expect((await vault.readReviewState()).cards).toEqual({});
    expect((await vault.readToday())!.items.map((i) => i.kind)).toEqual(["lesson"]);
  });

  it("a revisão fica na frente e fora do limite de minutos quando o agente gera a sessão", async () => {
    const { vault } = await vaults.make();
    await createEnsureToday({ vault, tutor: createScriptedTutor({ session: goodDraft }), now, log: () => {} }).ensure();
    const session = (await vault.readToday())!;
    expect(session.source).toBe("agent");
    expect(session.items.map((i) => i.kind)).toEqual(["review", "lesson"]);
  });
});
