import { renderAssessmentsSection } from "@tino/core";
import { describe, expect, it } from "vitest";
import { createTestContext, sampleCourse, sampleLesson } from "../testing/tool-test-data.ts";
import type { ToolContext } from "./tool-context.ts";
import { proposeSessionTool } from "./propose-session.tool.ts";
import { writePlanTool } from "./write-plan.tool.ts";
import { writeProfileTool } from "./write-profile.tool.ts";

const seed = { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] };

describe("write_profile", () => {
  it("grava, emite a ação created e depois changed", async () => {
    const { ctx, writes, events } = createTestContext();
    expect(await writeProfileTool.call({ body: "Dev backend." }, ctx)).toMatchObject({ ok: true });
    await writeProfileTool.call({ body: "Dev backend sênior.", repos: ["tino"] }, ctx);
    expect(writes).toEqual(["perfil.md", "perfil.md"]);
    expect(events.map((e) => e.type === "action" && e.action.verb)).toEqual(["created", "changed"]);
  });

  it("preserva a seção Avaliações do perfil atual, mesmo que o modelo a apague ou reescreva", async () => {
    const section = renderAssessmentsSection([{ concept: "locks", average: 40, count: 1, retention: null, mastery: 40 }]);
    const profile = { updatedAt: "2026-11-29", body: `Dev backend.\n\n${section}` };
    const forged = renderAssessmentsSection([{ concept: "tudo", average: 100, count: 9, retention: null, mastery: 100 }]);

    const erased = createTestContext({ seed: { profile } });
    await writeProfileTool.call({ body: "Dev backend sênior." }, erased.ctx);
    expect((await erased.ctx.vault.readProfile())?.body).toBe(`Dev backend.\n\nDev backend sênior.\n\n${section}`);

    const rewritten = createTestContext({ seed: { profile } });
    await writeProfileTool.call({ body: `Dev backend sênior.\n\n${forged}\n\n## Estudo\nNoites.` }, rewritten.ctx);
    expect((await rewritten.ctx.vault.readProfile())?.body).toBe(`Dev backend.\n\nDev backend sênior.\n\n## Estudo\nNoites.\n\n${section}`);
  });

  it("não inventa a seção Avaliações num perfil que não tem", async () => {
    const { ctx } = createTestContext();
    const forged = renderAssessmentsSection([{ concept: "tudo", average: 100, count: 9, retention: null, mastery: 100 }]);
    await writeProfileTool.call({ body: `Dev backend.\n\n${forged}` }, ctx);
    expect((await ctx.vault.readProfile())?.body).toBe("Dev backend.");
  });

  it("espera a fila de escrita antes de ler e gravar o perfil", async () => {
    let tail: Promise<unknown> = Promise.resolve();
    const serialize: ToolContext["serialize"] = (task) => {
      const run = tail.then(task);
      tail = run.catch(() => {});
      return run;
    };
    const { ctx, writes } = createTestContext({ serialize });
    let release: () => void = () => {};
    const held = serialize(() => new Promise<void>((resolve) => (release = resolve)));

    const call = writeProfileTool.call({ body: "Dev backend." }, ctx);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(writes).toEqual([]);

    release();
    await held;
    expect(await call).toMatchObject({ ok: true });
    expect(writes).toEqual(["perfil.md"]);
  });

  it("recusa corpo vazio sem gravar", async () => {
    const { ctx, writes } = createTestContext();
    expect(await writeProfileTool.call({ body: "" }, ctx)).toMatchObject({ ok: false, code: "invalid_input" });
    expect(writes).toEqual([]);
  });

  const old = { updatedAt: "2026-11-29", body: "Dev backend.\n\nEstudo à noite.", repos: ["tino"] };

  it("guarda uma frase nova sem apagar o texto nem os repositórios que o modelo nunca leu", async () => {
    const { ctx } = createTestContext({ seed: { profile: old } });
    await writeProfileTool.call({ body: "Prefiro exemplos curtos.", repos: ["outro"] }, ctx);
    expect(await ctx.vault.readProfile()).toMatchObject({ body: "Dev backend.\n\nEstudo à noite.\n\nPrefiro exemplos curtos.", repos: ["tino", "outro"] });
  });

  it("não duplica o texto antigo quando o modelo reenvia tudo", async () => {
    const { ctx } = createTestContext({ seed: { profile: old } });
    await writeProfileTool.call({ body: `${old.body}\n\nNovo.` }, ctx);
    expect((await ctx.vault.readProfile())?.body).toBe(`${old.body}\n\nNovo.`);
  });

  it("troca ou apaga só o trecho citado, sem interpretar $ no texto novo", async () => {
    const { ctx } = createTestContext({ seed: { profile: old } });
    await writeProfileTool.call({ body: "Dev $& sênior.", replaces: "Dev backend." }, ctx);
    expect((await ctx.vault.readProfile())?.body).toBe("Dev $& sênior.\n\nEstudo à noite.");
    await writeProfileTool.call({ body: "", replaces: "\n\nEstudo à noite." }, ctx);
    expect((await ctx.vault.readProfile())?.body).toBe("Dev $& sênior.");
  });

  it("recusa trecho que o aluno já mudou ou que aparece mais de uma vez", async () => {
    const { ctx, writes } = createTestContext({ seed: { profile: { ...old, body: "Rust. Go. Rust." } } });
    const gone = await writeProfileTool.call({ body: "x", replaces: "Dev backend." }, ctx);
    expect(gone).toMatchObject({ ok: false, code: "invalid_input" });
    expect(gone.text).toContain("Esse trecho não está no texto atual.");
    const twice = await writeProfileTool.call({ body: "x", replaces: "Rust." }, ctx);
    expect(twice.text).toContain("Esse trecho aparece 2 vezes");
    expect(writes).toEqual([]);
  });

  it("não grava por cima de um perfil ilegível", async () => {
    const { ctx, writes } = createTestContext();
    const broken = { ...ctx, vault: { ...ctx.vault, readProfile: async () => null, issues: () => [{ path: "perfil.md", message: "frontmatter inválido" }] } };
    expect(await writeProfileTool.call({ body: "Perfil novo." }, broken)).toMatchObject({ ok: false, code: "precondition_failed" });
    expect(writes).toEqual([]);
  });
});

describe("write_plan", () => {
  it("grava o plano com o curso existente", async () => {
    const { ctx, writes } = createTestContext({ seed });
    expect(await writePlanTool.call({ currentCourse: "backend", dailyMinutes: 30, body: "Foco em filas." }, ctx)).toMatchObject({ ok: true });
    expect(writes).toEqual(["plano.md"]);
  });

  it("sem curso informado, mantém o estudo em foco", async () => {
    const { ctx } = createTestContext({ seed });
    await writePlanTool.call({ currentCourse: "backend", body: "Foco em filas." }, ctx);
    expect(await writePlanTool.call({ dailyMinutes: 40, body: "Mais tempo." }, ctx)).toMatchObject({ ok: true });
    expect(await ctx.vault.readPlan()).toMatchObject({ currentCourse: "backend", dailyMinutes: 40 });
  });

  it("só com o texto, mantém minutos e duração", async () => {
    const { ctx } = createTestContext({ seed });
    await writePlanTool.call({ dailyMinutes: 40, weeks: 8, body: "Foco em filas." }, ctx);
    expect(await writePlanTool.call({ body: "Outro texto." }, ctx)).toMatchObject({ ok: true });
    expect(await ctx.vault.readPlan()).toMatchObject({ dailyMinutes: 40, weeks: 8, body: "Foco em filas.\n\nOutro texto." });
  });

  it("sem texto, muda só os campos; com replaces, só o trecho", async () => {
    const { ctx } = createTestContext({ seed });
    await writePlanTool.call({ dailyMinutes: 40, body: "Filas. Cache." }, ctx);
    await writePlanTool.call({ dailyMinutes: 20 }, ctx);
    expect(await ctx.vault.readPlan()).toMatchObject({ dailyMinutes: 20, body: "Filas. Cache." });
    await writePlanTool.call({ body: "Logs.", replaces: "Cache." }, ctx);
    expect(await ctx.vault.readPlan()).toMatchObject({ dailyMinutes: 20, body: "Filas. Logs." });
  });

  it("o primeiro plano exige texto", async () => {
    const { ctx, writes } = createTestContext({ seed });
    expect(await writePlanTool.call({ dailyMinutes: 20 }, ctx)).toMatchObject({ ok: false, code: "invalid_input" });
    expect(writes).toEqual([]);
  });

  it("não grava por cima de um plano ilegível", async () => {
    const { ctx, writes } = createTestContext({ seed });
    const broken = { ...ctx, vault: { ...ctx.vault, readPlan: async () => null, issues: () => [{ path: "plano.md", message: "frontmatter inválido" }] } };
    expect(await writePlanTool.call({ body: "Plano novo." }, broken)).toMatchObject({ ok: false, code: "precondition_failed" });
    expect(writes).toEqual([]);
  });

  it("recusa curso inexistente e minutos fora da faixa", async () => {
    const { ctx } = createTestContext({ seed });
    expect(await writePlanTool.call({ currentCourse: "nada", body: "x" }, ctx)).toMatchObject({ ok: false, code: "not_found" });
    expect(await writePlanTool.call({ dailyMinutes: 5, body: "x" }, ctx)).toMatchObject({ ok: false, code: "invalid_input" });
  });
});

describe("propose_session", () => {
  const draft = { rationale: "Revisar e avançar.", items: [{ kind: "lesson" as const, lessonRef: { courseId: "backend", lessonId: "01-filas" } }] };

  it("aceita a sessão e guarda o rascunho", async () => {
    const { ctx } = createTestContext({ seed });
    expect(await proposeSessionTool.call(draft, ctx)).toMatchObject({ ok: true });
    expect(ctx.proposed.draft).toEqual(draft);
  });

  it("rejeita aula que não existe, sem guardar", async () => {
    const { ctx } = createTestContext({ seed });
    const bad = { ...draft, items: [{ kind: "lesson" as const, lessonRef: { courseId: "backend", lessonId: "09-nada" } }] };
    expect(await proposeSessionTool.call(bad, ctx)).toMatchObject({ ok: false, code: "precondition_failed" });
    expect(ctx.proposed.draft).toBeNull();
  });

  it("rejeita aula de curso arquivado, sem guardar", async () => {
    const { ctx } = createTestContext({ seed });
    await ctx.vault.writeStudies({ version: 1, archived: ["backend"] });
    const result = await proposeSessionTool.call(draft, ctx);
    expect(result).toMatchObject({ ok: false, code: "precondition_failed" });
    expect(result.text).toContain("arquivou o curso backend");
    expect(ctx.proposed.draft).toBeNull();
  });

  it("rejeita sessão acima do tempo diário", async () => {
    const { ctx } = createTestContext({ seed });
    const long = { ...draft, items: Array.from({ length: 4 }, () => draft.items[0]!) };
    expect(await proposeSessionTool.call(long, ctx)).toMatchObject({ ok: false, code: "precondition_failed" });
  });
});
