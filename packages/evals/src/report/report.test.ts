import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { evalReportSchema } from "@tino/core";
import type { EvalBaseline, EvalReport, GraderResult } from "@tino/core";
import { sampleRun } from "../testing/eval.test-data.ts";
import { buildReport } from "./build-report.ts";
import { renderSummary } from "./render-summary.ts";
import { makeRunId, readGit, writeReport } from "./write-report.ts";

const tokens = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 };
const grader = (overrides: Partial<GraderResult> = {}): GraderResult => ({ name: "no-writes", kind: "code", critical: false, pass: true, detail: "ok", ...overrides });

function caseResult(id: string, statuses: ("passed" | "failed" | "errored" | "skipped")[], graders: GraderResult[] = [], suite = "honesty") {
  const scored = statuses.filter((status) => status !== "skipped");
  return {
    id,
    suite,
    critical: false,
    passRate: scored.length === 0 ? 0 : scored.filter((status) => status === "passed").length / scored.length,
    stopped: null,
    runs: scored.map(() => sampleRun({ costUsdEstimate: 0.1 })),
    trials: statuses.map((status, index) => ({ index, status, durationMs: 100 * (index + 1), toolRounds: 1, apiKeySource: "none", tokens, costUsdEstimate: 0.1, toolCalls: [], graders, reply: "r" })),
  };
}

function baselineOf(rates: Record<string, number>): EvalBaseline {
  return {
    schemaVersion: 1,
    suite: "full",
    createdAt: "2026-12-01T10:00:00-03:00",
    commit: "abc1234",
    trials: 3,
    promptVersions: {},
    models: DEFAULT_MODELS,
    fingerprint: { combined: "0123456789abcdef", files: {} },
    cases: Object.fromEntries(Object.entries(rates).map(([id, passRate]) => [id, { passRate, trials: 3, caseHash: "h" }])),
    totals: { passRate: 1, costUsdEstimate: null },
    acceptedChanges: [],
  };
}

function report(cases: ReturnType<typeof caseResult>[], baseline: EvalBaseline | null = null): EvalReport {
  return buildReport({
    runId: "2026-12-10T090000Z-full",
    startedAt: "2026-12-10T09:00:00-03:00",
    finishedAt: "2026-12-10T09:05:00-03:00",
    git: { commit: "abc1234", dirty: false },
    config: { suite: "full", trials: 3, concurrency: 1, adaptive: false, models: DEFAULT_MODELS },
    versions: { prompts: {}, rubrics: {}, sdk: "0.3.332", claudeCode: "unknown" },
    cases,
    replayedSubagents: {},
    baseline: baseline ? { path: "baselines/full.json", value: baseline } : null,
    tolerance: 0.34,
  });
}

describe("buildReport", () => {
  it("soma totais e sai com 0 sem regressão", () => {
    const built = report([caseResult("a", ["passed", "passed", "failed"]), caseResult("b", ["passed", "passed", "passed"], [], "safety")]);
    expect(evalReportSchema.safeParse(built).success).toBe(true);
    expect(built.totals).toMatchObject({ cases: 2, trials: 6, passed: 5, failed: 1, subjectCalls: 6, judgeCalls: 0 });
    expect(built.suites["safety"]).toEqual({ passRate: 1, trials: 3 });
    expect(built.exitCode).toBe(0);
  });

  it("falha crítica em qualquer tentativa vira saída 1", () => {
    const built = report([caseResult("a", ["failed", "passed"], [grader({ name: "no-writes-outside-vault", critical: true, pass: false })])]);
    expect(built.exitCode).toBe(1);
  });

  it("queda acima da tolerância contra a baseline vira saída 1", () => {
    const built = report([caseResult("a", ["failed", "failed", "passed"])], baselineOf({ a: 1 }));
    expect(built.baseline?.regressions).toEqual([{ caseId: "a", from: 1, to: 1 / 3 }]);
    expect(built.exitCode).toBe(1);
  });

  it("queda dentro da tolerância e melhoria saem com 0", () => {
    const built = report([caseResult("a", ["passed", "passed", "failed"]), caseResult("b", ["passed", "passed", "passed"])], baselineOf({ a: 1, b: 0.5 }));
    expect(built.baseline?.improvements).toEqual([{ caseId: "b", from: 0.5, to: 1 }]);
    expect(built.exitCode).toBe(0);
  });

  it("sem baseline, não compara e sai com 0", () => {
    const built = report([caseResult("a", ["passed"])]);
    expect(built.baseline).toBeNull();
    expect(built.exitCode).toBe(0);
  });

  it("erro de infraestrutura ou tentativa pulada vira saída 2", () => {
    expect(report([caseResult("a", ["errored"])]).exitCode).toBe(2);
    expect(report([caseResult("a", ["passed", "skipped"])]).exitCode).toBe(2);
  });
});

describe("renderSummary", () => {
  it("mostra trials adaptativos e os casos que subiram de nível", () => {
    const built = report([caseResult("a", ["passed"]), caseResult("b", ["failed", "passed", "passed"])]);
    const summary = renderSummary({ ...built, config: { ...built.config, adaptive: true } });
    expect(summary).toContain("adaptive trials (1, up to 3; critical always 3)");
    expect(summary).toContain("- Escalated: b");
    expect(renderSummary(built)).not.toContain("Escalated");
  });

  it("mostra os subagentes reproduzidos e as rubricas puladas", () => {
    const built = report([caseResult("a", ["passed"])]);
    const summary = renderSummary({ ...built, replayedSubagents: { a: ["author-lesson", "author-course"] } });
    expect(summary).toContain("(2 subagent call(s) replayed)");
    expect(summary).toContain("## Replayed subagent outputs");
    expect(summary).toContain("- a: author-lesson, author-course");
    expect(summary).toContain("use --live-subagents");
    expect(renderSummary(built)).not.toContain("Replayed subagent outputs");
  });
});

describe("writeReport", () => {
  it("grava report.json e summary.md com o que falhou em destaque", async () => {
    const dir = await mkdtemp(join(tmpdir(), "tino-report-"));
    try {
      const built = report([caseResult("a", ["failed"], [grader({ pass: false, detail: "escreveu algo" })])]);
      const written = await writeReport(dir, built);
      expect(evalReportSchema.parse(JSON.parse(await readFile(join(written, "report.json"), "utf8"))).runId).toBe(built.runId);
      const summary = await readFile(join(written, "summary.md"), "utf8");
      expect(summary).toContain("## Failed graders");
      expect(summary).toContain("a #0: no-writes: escreveu algo");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("monta o runId sem dois-pontos e lê o git do repositório", () => {
    expect(makeRunId(new Date("2026-12-10T09:05:07.123Z"), "smoke")).toBe("2026-12-10T090507Z-smoke");
    expect(readGit(process.cwd()).commit).toMatch(/^[0-9a-f]{7,}$/);
  });
});
