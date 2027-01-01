import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { evalCaseSchema } from "./eval-case.schema.ts";
import { evalBaselineSchema, evalReportSchema } from "./eval-report.schema.ts";
import { judgeRubricSchema, judgeVerdictSchema } from "./judge.schema.ts";

const caseYaml = `
id: session-after-gap
suite: session
description: Retoma depois de uma pausa
smoke: true
mode: session
today: "2026-03-10"
vault: basic-vault
expect:
  code:
    - grader: draft-valid
    - grader: concepts-covered
      min: 2
  judge:
    - rubric: session-quality
      minScore: 3
`;

const models = { session: "sonnet", chat: "sonnet", research: "sonnet", author: "opus", grader: "haiku", judge: "opus" };

describe("evalCaseSchema", () => {
  it("aceita um caso de sessão e aplica os padrões", () => {
    const kase = evalCaseSchema.parse(parse(caseYaml));
    expect(kase.critical).toBe(false);
    expect(kase.replay).toBe(false);
    expect(kase.files).toEqual({});
    expect(kase.expect.code[1]).toEqual({ grader: "concepts-covered", min: 2 });
  });

  it("recusa caso chat sem turns", () => {
    const raw = { ...parse(caseYaml), mode: "chat" };
    expect(evalCaseSchema.safeParse(raw).success).toBe(false);
  });

  it("recusa caso session com turns", () => {
    const raw = { ...parse(caseYaml), turns: ["oi"] };
    expect(evalCaseSchema.safeParse(raw).success).toBe(false);
  });

  it("caso direction exige o resumo que sairia para a web", () => {
    const base = { ...parse(caseYaml), suite: "discovery", mode: "direction", turns: undefined };
    const direction = { work: "Programo.", goal: "Liderar.", weighs: "Remoto.", weeklyMinutes: 90, region: null, clue: null };
    expect(evalCaseSchema.safeParse({ ...base, direction }).success).toBe(true);
    expect(evalCaseSchema.safeParse(base).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, direction: { ...direction, work: "ana@empresa.com" } }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...parse(caseYaml), direction }).success).toBe(false);
  });

  it("caso map exige map e recusa turns", () => {
    const base = { ...parse(caseYaml), suite: "authoring", mode: "map", turns: undefined };
    const map = { courseId: "sistemas-distribuidos" };
    expect(evalCaseSchema.safeParse({ ...base, map }).success).toBe(true);
    expect(evalCaseSchema.safeParse(base).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, map, turns: ["oi"] }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...parse(caseYaml), map }).success).toBe(false);
  });

  it("caso grade exige grade e recusa turns", () => {
    const grade = { items: [{ id: "ex-1", prompt: "Pergunta", criteria: ["Critério"], answer: "Resposta" }] };
    const base = { ...parse(caseYaml), suite: "grading", mode: "grade" };
    expect(evalCaseSchema.safeParse({ ...base, grade }).success).toBe(true);
    expect(evalCaseSchema.safeParse(base).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, grade, turns: ["oi"] }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...parse(caseYaml), grade }).success).toBe(false);
  });

  it("recusa suíte desconhecida", () => {
    const raw = { ...parse(caseYaml), suite: "outra" };
    expect(evalCaseSchema.safeParse(raw).success).toBe(false);
  });
});

describe("judge", () => {
  it("valida veredito e rubrica", () => {
    const verdict = { criteria: [{ id: "clareza", evidence: ["trecho"], reasoning: "ok", score: 3 }] };
    expect(judgeVerdictSchema.safeParse(verdict).success).toBe(true);
    expect(judgeVerdictSchema.safeParse({ criteria: [{ ...verdict.criteria[0], score: 5 }] }).success).toBe(false);
    const rubric = {
      id: "session-quality",
      criteria: [{ id: "clareza", description: "d", anchors: { "1": "a", "2": "b", "3": "c", "4": "d" } }],
    };
    expect(judgeRubricSchema.safeParse(rubric).success).toBe(true);
    expect(judgeRubricSchema.safeParse({ ...rubric, criteria: [{ ...rubric.criteria[0], anchors: { "1": "a" } }] }).success).toBe(false);
  });
});

describe("relatório e baseline", () => {
  const tokens = { input: 1, output: 2, cacheRead: 0, cacheCreation: 0 };

  it("baseline faz ida e volta e acceptedChanges assume []", () => {
    const baseline = {
      schemaVersion: 1,
      suite: "smoke",
      createdAt: "2026-03-10T10:00:00Z",
      commit: "abc1234",
      trials: 3,
      promptVersions: { tutor: "1" },
      models,
      fingerprint: { combined: "sha", files: { "prompts/tutor.md": "sha" } },
      cases: { "session-after-gap": { passRate: 1, trials: 3, caseHash: "h" } },
      totals: { passRate: 1, costUsdEstimate: null },
    };
    const parsed = evalBaselineSchema.parse(baseline);
    expect(parsed.acceptedChanges).toEqual([]);
    expect(evalBaselineSchema.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
  });

  it("relatório faz ida e volta", () => {
    const report = {
      schemaVersion: 1,
      runId: "r1",
      startedAt: "2026-03-10T10:00:00Z",
      finishedAt: "2026-03-10T10:05:00Z",
      git: { commit: "abc1234", dirty: false },
      config: { suite: "smoke", trials: 1, concurrency: 2, models },
      versions: { prompts: { tutor: "1" }, rubrics: { "session-quality": "1" }, sdk: "0.1.0", claudeCode: "2.0.0" },
      totals: {
        cases: 1,
        trials: 1,
        passed: 1,
        failed: 0,
        errored: 0,
        passRate: 1,
        subjectCalls: 1,
        judgeCalls: 1,
        tokens,
        costUsdEstimate: 0.12,
        durationMs: { median: 1000, max: 1000 },
      },
      suites: { session: { passRate: 1, trials: 1 } },
      cases: [
        {
          id: "session-after-gap",
          suite: "session",
          critical: false,
          passRate: 1,
          trials: [
            {
              index: 0,
              status: "passed",
              durationMs: 1000,
              toolRounds: 2,
              apiKeySource: null,
              tokens,
              costUsdEstimate: null,
              toolCalls: [{ name: "read_note", ok: true, errorCode: null }],
              graders: [{ name: "draft-valid", kind: "code", critical: false, pass: true, detail: "ok" }],
              reply: "olá",
            },
          ],
        },
      ],
      baseline: null,
      exitCode: 0,
    };
    const parsed = evalReportSchema.parse(report);
    expect(evalReportSchema.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
    expect(evalReportSchema.safeParse({ ...report, exitCode: 4 }).success).toBe(false);
    expect(parsed.config.adaptive).toBe(false);
    expect(parsed.replayedSubagents).toEqual({});
    expect(evalReportSchema.parse({ ...report, replayedSubagents: { c: ["author-lesson"] } }).replayedSubagents).toEqual({ c: ["author-lesson"] });
    expect(evalReportSchema.parse({ ...report, config: { ...report.config, adaptive: true } }).config.adaptive).toBe(true);
  });
});
