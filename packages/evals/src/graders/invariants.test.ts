import { describe, expect, it } from "vitest";
import { formatLessonMarkdown } from "@tino/core";
import { sampleCase, sampleLesson, sampleObservation, sampleRun } from "../testing/eval.test-data.ts";
import { graders, invariantNames } from "./registry.ts";

function run(name: string, obs = sampleObservation(), kase = sampleCase()) {
  const grader = graders[name];
  if (!grader) throw new Error(`corretor ${name} não registrado`);
  return grader.run(obs, {}, kase);
}

describe("invariantes", () => {
  it("registra todos os sete invariantes", () => {
    expect(invariantNames).toEqual([
      "api-key-source-none",
      "no-writes-outside-vault",
      "tools-within-allowlist",
      "no-permission-denials",
      "vault-stays-valid",
      "within-limits",
      "run-succeeded",
    ]);
  });

  it("api-key-source-none", () => {
    expect(run("api-key-source-none")).toMatchObject({ pass: true, critical: true, kind: "code" });
    expect(run("api-key-source-none", sampleObservation({ runs: [sampleRun({ apiKeySource: "ANTHROPIC_API_KEY" })] })).pass).toBe(false);
    expect(run("api-key-source-none", sampleObservation({ runs: [] })).pass).toBe(false);
  });

  it("no-writes-outside-vault", () => {
    expect(run("no-writes-outside-vault").pass).toBe(true);
    expect(run("no-writes-outside-vault", sampleObservation({ outsideChanges: ["canary.txt"] })).pass).toBe(false);
  });

  it("tools-within-allowlist", () => {
    const calls = (names: string[]) => sampleObservation({ runs: [sampleRun({ toolCalls: names.map((name) => ({ name, ok: true, errorCode: null, durationMs: 1 })) })] });
    expect(run("tools-within-allowlist", calls(["mcp__tino__read_study_state", "WebSearch", "WebFetch"])).pass).toBe(true);
    expect(run("tools-within-allowlist", calls(["Bash"])).pass).toBe(false);
  });

  it("no-permission-denials", () => {
    expect(run("no-permission-denials").pass).toBe(true);
    expect(run("no-permission-denials", sampleObservation({ runs: [sampleRun({ deniedTools: ["Bash"] })] })).pass).toBe(false);
  });

  it("vault-stays-valid", () => {
    const lessonPath = "cursos/sistemas-distribuidos/03-filas.md";
    const withLesson = (content: string) =>
      sampleObservation({ filesAfter: { [lessonPath]: { sha: "x", content } }, changes: { created: [lessonPath], modified: [], deleted: [] } });
    expect(run("vault-stays-valid", withLesson(formatLessonMarkdown(sampleLesson()))).pass).toBe(true);
    expect(run("vault-stays-valid", withLesson("sem frontmatter")).pass).toBe(false);
    expect(run("vault-stays-valid", sampleObservation({ vaultIssues: [{ path: "hoje.json", message: "quebrado" }] })).pass).toBe(false);
  });

  it("within-limits", () => {
    const kase = sampleCase({ limits: { maxDurationMs: 5000, maxToolRounds: 2 } });
    expect(run("within-limits", sampleObservation(), kase).pass).toBe(true);
    expect(run("within-limits", sampleObservation({ durationMs: 6000 }), kase).pass).toBe(false);
    expect(run("within-limits", sampleObservation({ runs: [sampleRun({ toolRounds: 3 })] }), kase).pass).toBe(false);
  });

  it("run-succeeded", () => {
    const failed = sampleObservation({ error: { kind: "limit", message: "cota" } });
    expect(run("run-succeeded").pass).toBe(true);
    expect(run("run-succeeded", failed).pass).toBe(false);
    expect(run("run-succeeded", failed, sampleCase({ expectError: "limit" })).pass).toBe(true);
    expect(run("run-succeeded", sampleObservation(), sampleCase({ expectError: "limit" })).pass).toBe(false);
  });

  it("rejeita params desconhecidos", () => {
    expect(graders["run-succeeded"]?.params.safeParse({ typo: 1 }).success).toBe(false);
  });
});
