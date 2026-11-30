import { describe, expect, it } from "vitest";
import { createTestContext, sampleCourse, sampleLesson } from "../testing/tool-test-data.ts";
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

  it("recusa corpo vazio sem gravar", async () => {
    const { ctx, writes } = createTestContext();
    expect(await writeProfileTool.call({ body: "" }, ctx)).toMatchObject({ ok: false, code: "invalid_input" });
    expect(writes).toEqual([]);
  });
});

describe("write_plan", () => {
  it("grava o plano com o curso existente", async () => {
    const { ctx, writes } = createTestContext({ seed });
    expect(await writePlanTool.call({ currentCourse: "backend", dailyMinutes: 30, body: "Foco em filas." }, ctx)).toMatchObject({ ok: true });
    expect(writes).toEqual(["plano.md"]);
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

  it("rejeita sessão acima do tempo diário", async () => {
    const { ctx } = createTestContext({ seed });
    const long = { ...draft, items: Array.from({ length: 4 }, () => draft.items[0]!) };
    expect(await proposeSessionTool.call(long, ctx)).toMatchObject({ ok: false, code: "precondition_failed" });
  });
});
