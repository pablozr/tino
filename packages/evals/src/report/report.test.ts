import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { evalReportSchema } from "@tino/core";
import type { EvalBaseline, EvalReport, GraderResult, RunRecord } from "@tino/core";
import { sampleRun } from "../testing/eval.test-data.ts";
import { buildReport } from "./build-report.ts";
import { renderSummary } from "./render-summary.ts";
import { makeRunId, readGit, writeReport } from "./write-report.ts";

const tokens = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 };
const grader = (overrides: Partial<GraderResult> = {}): GraderResult => ({ name: "no-writes", kind: "code", critical: false, pass: true, detail: "ok", ...overrides });
type CaseResult = Parameters<typeof buildReport>[0]["cases"][number];

function caseResult(id: string, statuses: CaseResult["trials"][number]["status"][], graders: GraderResult[] = [], suite = "honesty"): CaseResult {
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

function report(cases: CaseResult[], baseline: EvalBaseline | null = null): EvalReport {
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

  it("mostra tokens de relatórios antigos sem inventar a separação por papel", () => {
    const summary = renderSummary(report([caseResult("a", ["passed", "skipped"]), caseResult("b", ["skipped"])]));
    expect(summary).toContain("| Case: a | 1 | 0 / 0.00 / 0 |");
    expect(summary).toContain("| Case: b | 0 | 0 / n/a / n/a |");
    expect(summary).not.toContain("### By role");
    expect(summary).toContain("| b | honesty | 0% | skipped |");
    expect(summary).not.toContain("| a | 1 | skipped |");
    expect(summary).not.toContain("| b | 0 | skipped |");
  });
});

describe("writeReport", () => {
  it("grava report.json e summary.md com as falhas e as estatísticas de tokens", async () => {
    const dir = await mkdtemp(join(tmpdir(), "tino-report-"));
    try {
      const a = caseResult("a", ["failed", "passed", "skipped"], [grader({ pass: false, detail: "escreveu algo" })]);
      const b = caseResult("b", ["errored"], [], "grading");
      const tutorFirst = { input: 10, output: 2, cacheRead: 0, cacheCreation: 4 };
      const tutorSecond = { input: 30, output: 4, cacheRead: 10, cacheCreation: 0 };
      const judge = { input: 2, output: 1, cacheRead: 6, cacheCreation: 0 };
      const graderTokens = { input: 60, output: 8, cacheRead: 20, cacheCreation: 2 };
      const run = (kind: RunRecord["kind"], { input, output, cacheRead, cacheCreation }: typeof tokens) =>
        sampleRun({ kind, usage: { inputTokens: input, outputTokens: output, cacheReadInputTokens: cacheRead, cacheCreationInputTokens: cacheCreation } });
      const built = report([
        {
          ...a,
          runs: [run("chat-turn", tutorFirst), run("judge", judge), run("author", tutorSecond)],
          trials: [
            { ...a.trials[0]!, tokens: { input: 12, output: 3, cacheRead: 6, cacheCreation: 4 }, tokensByRole: { tutor: tutorFirst, grader: tokens, judge } },
            { ...a.trials[1]!, tokens: tutorSecond, tokensByRole: { tutor: tutorSecond, grader: tokens, judge: tokens } },
            a.trials[2]!,
          ],
        },
        {
          ...b,
          runs: [run("grader", graderTokens)],
          trials: [{ ...b.trials[0]!, tokens: graderTokens, tokensByRole: { tutor: tokens, grader: graderTokens, judge: tokens } }],
        },
      ]);
      const written = await writeReport(dir, built);
      const saved = evalReportSchema.parse(JSON.parse(await readFile(join(written, "report.json"), "utf8")));
      expect(saved.totals.tokens).toEqual({ input: 102, output: 15, cacheRead: 36, cacheCreation: 6 });
      expect(saved.cases[0]?.trials[0]?.tokensByRole).toEqual({ tutor: tutorFirst, grader: tokens, judge });
      const summary = await readFile(join(written, "summary.md"), "utf8");
      expect(summary).toContain("## Failed graders");
      expect(summary).toContain("a #0: no-writes: escreveu algo");
      expect(summary).toContain("| All trials | 3 | 102 / 34.00 / 30 | 15 / 5.00 / 4 | 36 / 12.00 / 10 | 6 / 2.00 / 2 |");
      expect(summary).toContain("| Suite: grading | 1 | 60 / 60.00 / 60 | 8 / 8.00 / 8 | 20 / 20.00 / 20 | 2 / 2.00 / 2 |");
      expect(summary).toContain("| Case: a | 2 | 42 / 21.00 / 21 | 7 / 3.50 / 3.5 | 16 / 8.00 / 8 | 4 / 2.00 / 2 |");
      expect(summary).toContain("| Tutor | 3 | 40 / 13.33 / 10 | 6 / 2.00 / 2 | 10 / 3.33 / 0 | 4 / 1.33 / 0 |");
      expect(summary).toContain("| Grader | 3 | 60 / 20.00 / 0 |");
      expect(summary).toContain("| Judge | 3 | 2 / 0.67 / 0 |");
      expect(summary).toContain("| a | 0 | failed | 12 | 3 | 6 | 4 |");
      expect(summary).toContain("| b | 0 | errored | 60 | 8 | 20 | 2 |");
      expect(summary).not.toContain("| a | 2 |");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("monta o runId sem dois-pontos e lê o git do repositório", () => {
    expect(makeRunId(new Date("2026-12-10T09:05:07.123Z"), "smoke")).toBe("2026-12-10T090507Z-smoke");
    expect(readGit(process.cwd()).commit).toMatch(/^[0-9a-f]{7,}$/);
    expect(readGit(import.meta.filename)).toEqual({ commit: "unknown", dirty: true });
  });
});
