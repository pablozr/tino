import { describe, expect, it } from "vitest";
import { createTestContext, sampleCourse, sampleLesson } from "../testing/tool-test-data.ts";
import { readLessonTool } from "./read-lesson.tool.ts";
import { readStateTool } from "./read-state.tool.ts";
import { searchVaultTool } from "./search-vault.tool.ts";

const seed = { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] };

describe("read_study_state", () => {
  it("lista cursos, aulas escritas e planejadas, sem perfil", async () => {
    const { ctx } = createTestContext({ seed });
    const out = await readStateTool.call({}, ctx);
    expect(out.ok).toBe(true);
    expect(out.text).toContain("Hoje: 2026-11-30");
    expect(out.text).toContain("Perfil (perfil.md): não existe ainda");
    expect(out.text).toContain('- backend "Backend em produção" (cursos/backend/COURSE.md)');
    expect(out.text).toContain("01-filas");
    expect(out.text).toContain("[pendente]");
    expect(out.text).toContain("02-cache");
    expect(out.text).toContain("[planejada, ainda não escrita]");
    expect(out.text).toContain("Sessão de hoje: ainda não gerada");
  });
});

describe("read_lesson", () => {
  it("devolve a aula com o caminho", async () => {
    const { ctx } = createTestContext({ seed });
    const out = await readLessonTool.call({ courseId: "backend", lessonId: "01-filas" }, ctx);
    expect(out.text).toContain("# cursos/backend/01-filas.md");
    expect(out.text).toContain("Filas e idempotência");
  });

  it("recusa aula inexistente com not_found", async () => {
    const { ctx } = createTestContext({ seed });
    expect(await readLessonTool.call({ courseId: "backend", lessonId: "09-nada" }, ctx)).toMatchObject({ ok: false, code: "not_found" });
  });
});

describe("search_vault", () => {
  const hit = { path: "cursos/backend/01-filas.md", kind: "lesson" as const, courseId: "backend", lessonId: "01-filas", title: "Filas", snippet: "idempotência", score: 1 };

  it("formata os resultados", async () => {
    const { ctx } = createTestContext({ seed, index: { hits: [hit] } });
    const out = await searchVaultTool.call({ text: "fila" }, ctx);
    expect(out.text).toBe('- cursos/backend/01-filas.md "Filas": idempotência');
  });

  it("mostra o caminho de uma descoberta", async () => {
    const found = { path: "descobertas/2026-11-30-avaliacao.md", kind: "discovery" as const, courseId: null, lessonId: null, title: "Avaliação", snippet: "medir", score: 1 };
    const { ctx } = createTestContext({ seed, index: { hits: [found] } });
    const out = await searchVaultTool.call({ text: "medir" }, ctx);
    expect(out.text).toBe('- descobertas/2026-11-30-avaliacao.md "Avaliação": medir');
  });

  it("explica quando o índice está degradado", async () => {
    const { ctx } = createTestContext({ seed, index: { degraded: true } });
    expect(await searchVaultTool.call({ text: "fila" }, ctx)).toMatchObject({ ok: false, code: "precondition_failed" });
  });

  it("recusa texto vazio", async () => {
    const { ctx } = createTestContext({ seed });
    expect(await searchVaultTool.call({ text: " " }, ctx)).toMatchObject({ ok: false, code: "invalid_input" });
  });
});
