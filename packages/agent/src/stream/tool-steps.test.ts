import { describe, expect, it } from "vitest";
import { TOOL_PREFIX } from "../runtime/claude/agent-options.ts";
import { describeToolStep } from "./tool-steps.ts";

const lesson = { courseId: "algoritmos", lessonId: "03-filas" };

describe("describeToolStep", () => {
  it.each([
    ["read_study_state", {}, { kind: "read", label: "Leu o estado do estudo" }],
    ["read_lesson", lesson, { kind: "read", label: "Leu a aula", detail: "cursos/algoritmos/03-filas.md" }],
    ["search_vault", { text: "filas" }, { kind: "search", label: "Buscou nas suas notas", detail: "filas" }],
    ["author_lesson", { ...lesson, brief: "x" }, { kind: "write", label: "Escreveu a aula", detail: "cursos/algoritmos/03-filas.md" }],
    ["fix_lesson", { ...lesson, edits: [], accepted: false }, { kind: "read", label: "Conferiu a correção", detail: "cursos/algoritmos/03-filas.md" }],
    ["fix_lesson", { ...lesson, edits: [], accepted: true }, { kind: "write", label: "Corrigiu a aula", detail: "cursos/algoritmos/03-filas.md" }],
    ["author_course", { courseId: "algoritmos", brief: "x" }, { kind: "write", label: "Criou o curso", detail: "cursos/algoritmos" }],
    ["discover_topics", { brief: "x" }, { kind: "web", label: "Pesquisou assuntos" }],
    ["save_interest", { text: "x" }, { kind: "write", label: "Guardou o interesse" }],
    ["update_saved", { id: "x" }, { kind: "write", label: "Atualizou um guardado" }],
    ["write_profile", { body: "x", repos: [] }, { kind: "write", label: "Atualizou o perfil", detail: "perfil.md" }],
    ["write_plan", { body: "x" }, { kind: "write", label: "Atualizou o plano", detail: "plano.md" }],
  ])("%s", (name, input, expected) => {
    expect(describeToolStep(`${TOOL_PREFIX}${name}`, input)).toMatchObject(expected);
  });

  it("descreve as ferramentas web nativas e as desconhecidas", () => {
    expect(describeToolStep("WebSearch", { query: "grafos" })).toEqual({ kind: "web", label: "Pesquisou na web", detail: "grafos" });
    expect(describeToolStep("WebFetch", { url: "https://a.dev" })).toEqual({ kind: "web", label: "Abriu uma página", detail: "https://a.dev" });
    expect(describeToolStep("Bash", {})).toEqual({ kind: "other", label: "Usou uma ferramenta" });
  });

  it("entrada inválida fica sem detalhe", () => {
    expect(describeToolStep(`${TOOL_PREFIX}read_lesson`, { courseId: 1 }).detail).toBeUndefined();
    expect(describeToolStep(`${TOOL_PREFIX}search_vault`, null).detail).toBeUndefined();
    expect(describeToolStep("WebSearch", {}).detail).toBeUndefined();
  });
});
