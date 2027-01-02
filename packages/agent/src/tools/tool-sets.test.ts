import { describe, expect, it } from "vitest";
import { createTestContext, sampleCourse, sampleLesson } from "../testing/tool-test-data.ts";
import { createClaudeToolServer } from "../runtime/claude/claude-runtime.ts";
import { createToolRunner, scopeTools, TOOL_SETS } from "./tool-sets.ts";

describe("TOOL_SETS", () => {
  it("define as ferramentas de cada modo, sem nunca expor Agent", () => {
    const names = (set: keyof typeof TOOL_SETS) => TOOL_SETS[set].map((t) => t.name);
    expect(names("chat")).toEqual(["read_study_state", "read_lesson", "search_vault", "author_lesson", "fix_lesson", "author_course", "discover_topics", "read_discovery_proposal", "save_interest", "update_saved", "write_profile", "write_plan"]);
    expect(names("interview")).toEqual(["read_study_state", "write_profile", "write_plan", "author_course"]);
    expect(names("session")).toEqual(["read_study_state", "read_lesson", "search_vault", "propose_session"]);
    for (const set of Object.values(TOOL_SETS)) expect(set.map((t) => t.name)).not.toContain("Agent");
  });

  it("somente leitura só nas ferramentas que não gravam", () => {
    const writers = Object.values(TOOL_SETS).flat().filter((t) => !t.readOnly).map((t) => t.name);
    expect(new Set(writers)).toEqual(new Set(["author_lesson", "fix_lesson", "author_course", "discover_topics", "save_interest", "update_saved", "write_profile", "write_plan", "propose_session"]));
  });
});

describe("createToolRunner", () => {
  it("executa pelo nome simples e recusa nome fora do conjunto", async () => {
    const { ctx } = createTestContext({ seed: { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] } });
    const runner = createToolRunner("session", ctx);
    expect(await runner.call("read_lesson", { courseId: "backend", lessonId: "01-filas" })).toMatchObject({ ok: true });
    expect(await runner.call("write_profile", { body: "x" })).toMatchObject({ ok: false, code: "invalid_input" });
  });
});

describe("createToolServer", () => {
  it("cria o servidor in-process chamado tino", () => {
    const { ctx } = createTestContext();
    const server = createClaudeToolServer(scopeTools("chat", ctx));
    expect(server).toMatchObject({ type: "sdk", name: "tino" });
  });
});
