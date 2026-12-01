import { describe, expect, it } from "vitest";
import { createTestContext, sampleCourse, sampleLesson } from "../testing/tool-test-data.ts";
import { updateSavedTool } from "./update-saved.tool.ts";

const seed = { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] };

async function withSaved() {
  const test = createTestContext({ seed });
  const item = await test.ctx.vault.addSaved({
    kind: "note",
    url: null,
    title: "Filas",
    savedAt: "2026-11-28T12:00:00.000Z",
    courseId: null,
    status: "open",
    resolvedAt: null,
    ref: null,
  });
  return { ...test, item };
}

describe("update_saved", () => {
  it("resolve como aula quando o arquivo da aula existe", async () => {
    const { ctx, item, events } = await withSaved();
    const out = await updateSavedTool.call({ id: item.id, status: "lesson", ref: "cursos/backend/01-filas.md" }, ctx);
    expect(out.ok).toBe(true);
    expect(await ctx.vault.listSaved()).toMatchObject([{ status: "lesson", ref: "cursos/backend/01-filas.md", resolvedAt: "2026-11-30T15:00:00.000Z" }]);
    expect(events).toEqual([
      { type: "action", action: { verb: "resolved", target: "saved", label: "Filas", detail: "virou aula", link: { screen: "lesson", courseId: "backend", lessonId: "01-filas" } } },
    ]);
  });

  it("resolve como curso quando o curso existe", async () => {
    const { ctx, item, events } = await withSaved();
    expect((await updateSavedTool.call({ id: item.id, status: "course", ref: "cursos/backend/COURSE.md" }, ctx)).ok).toBe(true);
    expect(events).toEqual([{ type: "action", action: { verb: "resolved", target: "saved", label: "Filas", detail: "virou curso" } }]);
  });

  it("recusa aula que ainda não foi escrita", async () => {
    const { ctx, item, writes } = await withSaved();
    const out = await updateSavedTool.call({ id: item.id, status: "lesson", ref: "cursos/backend/02-cache.md" }, ctx);
    expect(out).toMatchObject({ ok: false, code: "precondition_failed" });
    expect(writes).toEqual([`entrada/${item.id}.json`]);
  });

  it("recusa guardado já resolvido", async () => {
    const { ctx, item } = await withSaved();
    await updateSavedTool.call({ id: item.id, status: "discarded" }, ctx);
    expect(await updateSavedTool.call({ id: item.id, title: "Outro" }, ctx)).toMatchObject({ ok: false, code: "conflict" });
  });

  it("recusa id desconhecido", async () => {
    const { ctx } = await withSaved();
    expect(await updateSavedTool.call({ id: "2026-11-01-nada", status: "discarded" }, ctx)).toMatchObject({ ok: false, code: "not_found" });
  });

  it("descarta e emite a ação discarded", async () => {
    const { ctx, item, events } = await withSaved();
    await updateSavedTool.call({ id: item.id, status: "discarded" }, ctx);
    expect((await ctx.vault.listSaved())[0]).toMatchObject({ status: "discarded", ref: null });
    expect(events).toEqual([{ type: "action", action: { verb: "discarded", target: "saved", label: "Filas" } }]);
  });

  it("liga a um curso existente e recusa um inexistente", async () => {
    const { ctx, item, events } = await withSaved();
    expect(await updateSavedTool.call({ id: item.id, courseId: "frontend" }, ctx)).toMatchObject({ ok: false, code: "not_found" });
    expect((await updateSavedTool.call({ id: item.id, courseId: "backend", title: "Filas em prod" }, ctx)).ok).toBe(true);
    expect((await ctx.vault.listSaved())[0]).toMatchObject({ courseId: "backend", title: "Filas em prod", status: "open" });
    expect(events).toEqual([{ type: "action", action: { verb: "changed", target: "saved", label: "Filas em prod" } }]);
  });
});
