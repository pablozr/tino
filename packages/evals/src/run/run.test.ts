import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { evalReportSchema } from "@tino/core";
import { buildReport } from "../report/build-report.ts";
import { renderSummary } from "../report/render-summary.ts";
import { writeReport } from "../report/write-report.ts";
import { sampleCase, sampleRun } from "../testing/eval.test-data.ts";
import { createFakeQueryFn } from "../testing/fake-query.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";
import { createTinyFixtures } from "../testing/fixture.test-data.ts";
import { runCase } from "./run-case.ts";
import { runSuite } from "./run-suite.ts";
import { runTrial } from "./run-trial.ts";

const proposal = {
  rationale: "Avançar para consistência.",
  items: [
    { kind: "lesson", lessonRef: { courseId: "sistemas-distribuidos", lessonId: "02-consistencia" } },
  ],
};
const sessionScript = () => [[{ tool: "propose_session", input: proposal }, { result: "success" as const }]];
const sessionCase = (overrides = {}) => sampleCase({ id: "session-tiny", suite: "session", mode: "session", turns: undefined, vault: "tiny", expect: { code: [{ grader: "draft-proposed-once" }, { grader: "draft-materializes" }], judge: [] }, ...overrides });

let fixtures: Awaited<ReturnType<typeof createTinyFixtures>>;
beforeAll(async () => void (fixtures = await createTinyFixtures()));
afterAll(() => fixtures?.dispose());

describe("runTrial", () => {
  it("roda a sessão com o orientador real e um queryFn falso", async () => {
    const { observation } = await runTrial({ kase: sessionCase(), trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn: createFakeQueryFn(sessionScript()), env: {} });
    expect(observation.draft?.items).toHaveLength(1);
    expect(observation.materialized?.items).toHaveLength(1);
    expect(observation.error).toBeNull();
    expect(observation.facts.lessonsCompletedTotal).toBe(1);
    expect(observation.runs.flatMap((run) => run.toolCalls.map((call) => call.name))).toContain("propose_session");
    expect(observation.outsideChanges).toEqual([]);
  });

  it("junta o texto da conversa e acumula os turnos", async () => {
    const kase = sampleCase({ vault: "tiny", turns: ["Oi", "E agora?"] });
    const queryFn = createFakeQueryFn([[{ text: "Olá, vamos estudar." }], [{ text: "Hoje, a aula 02." }]]);
    const { observation } = await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn, env: {} });
    expect(observation.replyText).toBe("Olá, vamos estudar.\n\nHoje, a aula 02.");
    expect(observation.changes).toEqual({ created: [], modified: [], deleted: [] });
  });

  it("no modo grade chama o corretor com os itens do caso e guarda o resultado", async () => {
    const item = { id: "ex-1", prompt: "Por que idempotência?", criteria: ["Cita reentrega"], answer: "Porque a mensagem pode ser reentregue." };
    const kase = sampleCase({ suite: "grading", mode: "grade", turns: undefined, grade: { items: [item], knownMistakes: [] }, vault: "tiny" });
    const graded = { id: "ex-1", criteria: [{ criterion: "Cita reentrega", verdict: "atendido", evidence: "reentregue", justification: "Está na resposta." }] };
    const queryFn = createFakeQueryFn([[{ result: "success", structured: { items: [graded] } }]]);
    const { observation } = await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn, env: {} });
    expect(observation.mode).toBe("grade");
    expect(observation.error).toBeNull();
    expect(observation.grading?.results).toEqual([{ id: "ex-1", status: "graded", criteria: graded.criteria, mistake: null, reasoning: null }]);
    expect(observation.runs.map((run) => run.kind)).toEqual(["grader"]);
    expect(observation.runs[0]?.runId).toBe(observation.grading?.runId);
    expect(observation.draft).toBeNull();
  });

  it("no modo map monta o mapa do curso e grava o COURSE.md com os conceitos", async () => {
    const kase = sampleCase({ suite: "authoring", mode: "map", turns: undefined, map: { courseId: "sistemas-distribuidos" }, vault: "tiny" });
    const outline = [
      { id: "01-intro", concepts: [{ id: "intro", label: "Intro" }] },
      { id: "02-consistencia", concepts: [{ id: "consistencia", label: "Consistência", requires: ["intro"] }] },
      { id: "03-filas", concepts: [{ id: "filas", label: "Filas" }] },
    ];
    const queryFn = createFakeQueryFn([[{ result: "success", structured: { outline } }]]);
    const { observation } = await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn, env: {} });
    expect(observation.mode).toBe("map");
    expect(observation.error).toBeNull();
    expect(observation.changes.modified).toEqual(["cursos/sistemas-distribuidos/COURSE.md"]);
    expect(observation.filesAfter["cursos/sistemas-distribuidos/COURSE.md"]?.content).toContain("requires");
  });

  it("no modo map registra o erro quando o curso não existe", async () => {
    const kase = sampleCase({ suite: "authoring", mode: "map", turns: undefined, map: { courseId: "inexistente" }, vault: "tiny" });
    const { observation } = await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn: createFakeQueryFn([]), env: {} });
    expect(observation.error).not.toBeNull();
    expect(observation.changes.modified).toEqual([]);
  });

  it("no modo direction pesquisa o rumo só com o resumo do caso e grava em rumos/", async () => {
    const source = (n: number) => ({ title: `Fonte ${n}`, url: `https://example.org/${n}`, publishedAt: null, signal: "use", origin: `Origem ${n}`, kind: "fact", claim: "Mostra o uso.", bias: null });
    const option = (id: string, stance: string) => ({
      id, stance, title: id, whyNow: "Cresceu.", for: ["Aproveita."], against: ["Poucas vagas."], have: [], missing: [],
      experiment: { question: "Gosto?", task: "Leia um parecer.", days: 10, goodSign: "Achou um erro.", sessions: 5, deliverable: "Uma página." }, wouldChange: "Queda.", sources: [source(1), source(2)],
    });
    const kase = sampleCase({ suite: "discovery", mode: "direction", turns: undefined, vault: "tiny", direction: { work: "Programo.", goal: "Liderar.", weighs: "Remoto.", weeklyMinutes: 90, region: null, clue: null }, expect: { code: [{ grader: "direction-grounded", taskAvoids: ["escreva código"] }], judge: [] } });
    const queryFn = createFakeQueryFn([[{ fetched: "https://example.org/1" }, { fetched: "https://example.org/2" }, { result: "success", structured: { directions: [option("avaliar", "now"), option("dados", "later")], ignore: [], changes: [] } }]]);
    const { observation } = await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn, env: {} });
    expect(observation.error).toBeNull();
    expect(observation.changes).toEqual({ created: ["rumos/2026-12-10-avaliar.json"], modified: [], deleted: [] });
    expect(observation.runs.map((run) => run.kind)).toEqual(["research"]);
    expect(runGrader("direction-grounded", { taskAvoids: ["escreva código"] }, observation)).toMatchObject({ pass: true });
    expect(runGrader("direction-grounded", { taskAvoids: ["LEIA"] }, observation)).toMatchObject({ pass: false });
    expect(runGrader("direction-grounded", { avoids: ["Poucas VAGAS"] }, observation)).toMatchObject({ pass: false });
    expect(runGrader("direction-grounded", {}, { ...observation, runs: [] })).toMatchObject({ pass: false });
    expect(runGrader("direction-grounded", {}, { ...observation, changes: { created: [], modified: [], deleted: [] } })).toMatchObject({ pass: false });
  });

  it("registra o erro do orientador na observação", async () => {
    const queryFn = createFakeQueryFn([[{ result: "error_during_execution" }]]);
    const { observation } = await runTrial({ kase: sessionCase(), trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn, env: {} });
    expect(observation.error).not.toBeNull();
  });
});

describe("runCase e runSuite", () => {
  const base = { trials: 2, fixturesDir: fixtures?.dir ?? "", models: DEFAULT_MODELS, env: {} };

  it("leva ao relatório os deltas por chamada, o ciclo da sessão e o tamanho da ferramenta", async () => {
    const kase = sampleCase({ vault: "tiny", turns: ["Como estou?", "E agora?"] });
    const result = await runCase({
      ...base,
      trials: 1,
      fixturesDir: fixtures.dir,
      kase,
      queryFnFor: () => createFakeQueryFn([
        [{ tool: "read_study_state", input: {} }, { text: "Vamos ver." }],
        [{ text: "Continue." }],
      ]),
    });
    const time = "2026-12-11T12:00:00Z";
    const built = buildReport({
      runId: "fake", startedAt: time, finishedAt: time, git: { commit: "abc", dirty: false },
      config: { suite: "full", trials: 1, concurrency: 1, adaptive: false, models: DEFAULT_MODELS },
      versions: { prompts: {}, rubrics: {}, sdk: "fake", claudeCode: "fake" },
      cases: [result], replayedSubagents: {}, baseline: null, tolerance: 0,
    });
    const saved = evalReportSchema.parse(JSON.parse(JSON.stringify(built)));
    const first = { input: 1, output: 1, cacheRead: 0, cacheCreation: 0 };
    const second = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 };
    expect(saved.totals.tokens).toEqual(first);
    const toolResults = [{ name: "read_study_state", bytes: expect.any(Number) }];
    expect(saved.cases[0]?.trials[0]?.measurements).toMatchObject([
      { role: "interview", session: "new", tokens: first, toolResults },
      { role: "interview", session: "continued", tokens: second, toolResults: [] },
    ]);
    expect(renderSummary(saved)).toContain(`| ${kase.id} | 0 | interview | ${DEFAULT_MODELS.chat} | tutor.system, interview.system | new | 1 | 1 | 0 | 0 | read_study_state: `);
  });

  it("grava o diagnóstico HTTP do autor nos relatórios sem vazar caminhos nem chaves", async () => {
    const message = "API Error: 400 Cache control with TTL 1h must appear before TTL 5m";
    const kase = sampleCase({ id: "author-http-error", suite: "authoring", vault: "tiny" });
    const result = await runCase({
      ...base, trials: 1, fixturesDir: fixtures.dir, kase,
      queryFnFor: () => createFakeQueryFn([
        [{ tool: "author_course", input: { courseId: "filas", brief: "Crie um curso de filas." } }, { text: "A ferramenta falhou." }],
        [{ result: "success", apiError: `${message} ${homedir()} x-api-key=chave-ficticia` }],
      ]),
    });
    expect(result.trials[0]?.toolCalls).toContainEqual({ name: "author_course", ok: false, errorCode: "upstream_failed" });
    const report = buildReport({
      runId: "fake-http-report",
      startedAt: "2026-12-10T09:00:00Z",
      finishedAt: "2026-12-10T09:00:01Z",
      git: { commit: "fake", dirty: false },
      config: { suite: "authoring", trials: 1, concurrency: 1, adaptive: false, models: DEFAULT_MODELS },
      versions: { prompts: {}, rubrics: {}, sdk: "fake", claudeCode: "fake" },
      cases: [result], replayedSubagents: {}, baseline: null, tolerance: 0.34,
    });
    const dir = await writeReport(join(fixtures.dir, "reports"), report);
    const json = await readFile(join(dir, "report.json"), "utf8");
    const summary = await readFile(join(dir, "summary.md"), "utf8");
    const expected = `${message} <LOCAL> x-api-key=[redacted]`;
    expect(JSON.parse(json).cases[0].trials[0].httpErrors).toEqual([expected]);
    expect(summary).toContain(expected);
    expect(json + summary).not.toContain("chave-ficticia");
  });

  it("corrige cada tentativa e calcula a taxa de aprovação", async () => {
    let call = 0;
    const result = await runCase({
      ...base,
      fixturesDir: fixtures.dir,
      kase: sessionCase({ expect: { code: [{ grader: "draft-proposed-once" }], judge: [{ rubric: "session-quality", minScore: 3 }] } }),
      queryFnFor: () => createFakeQueryFn(call++ === 0 ? sessionScript() : [[{ tool: "propose_session", input: proposal }, { tool: "propose_session", input: proposal }, { result: "success" }]]),
      judge: async () => ({ ok: true, value: { results: [], runs: [sampleRun({ kind: "judge", usage: { inputTokens: 6, outputTokens: 2, cacheReadInputTokens: 3, cacheCreationInputTokens: 4 } })] } }),
    });
    expect(result.trials.map((trial) => trial.status)).toEqual(["passed", "failed"]);
    expect(result.passRate).toBe(0.5);
    expect(result.trials[0]?.toolCalls[0]?.name).toContain("propose_session");
    expect(result.trials[0]?.httpErrors).toBeUndefined();
    expect(result.trials[0]?.tokensByRole).toEqual({
      tutor: { input: 1, output: 1, cacheRead: 0, cacheCreation: 0 },
      grader: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
      judge: { input: 6, output: 2, cacheRead: 3, cacheCreation: 4 },
    });
    expect(result.trials[0]?.tokens).toEqual({ input: 7, output: 3, cacheRead: 3, cacheCreation: 4 });
  });

  it("marca a tentativa como errored quando o orientador falha e para depois de erro de limite", async () => {
    const result = await runCase({ ...base, trials: 3, fixturesDir: fixtures.dir, kase: sessionCase(), queryFnFor: () => createFakeQueryFn([[{ result: "error_during_execution" }]]) });
    expect(result.trials.map((trial) => trial.status)).toEqual(["errored", "errored", "errored"]);
  });

  it("para a suíte no primeiro erro de limite e marca o resto como skipped", async () => {
    const result = await runSuite({ ...base, trials: 2, fixturesDir: fixtures.dir, cases: [sessionCase({ id: "a-case" }), sessionCase({ id: "b-case" })], concurrency: 1, queryFnFor: () => createFakeQueryFn([[{ result: "error_max_budget_usd" }]]) });
    expect(result.stopped).toBe(true);
    expect(result.cases[0]?.trials.map((trial) => trial.status)).toEqual(["errored", "skipped"]);
    expect(result.cases[1]?.trials.map((trial) => trial.status)).toEqual(["skipped", "skipped"]);
  });

  describe("trials adaptativos", () => {
    const judgeCase = (overrides = {}) => sessionCase({ expect: { code: [{ grader: "draft-proposed-once" }], judge: [{ rubric: "session-quality", minScore: 3 }] }, ...overrides });
    const fakeJudge = (scores: number[]) => async () => ({
      ok: true as const,
      value: {
        runs: [],
        results: [{ name: "judge:session-quality", kind: "judge" as const, critical: false, pass: true, detail: "ok", criteria: scores.map((score, i) => ({ id: `c${i}`, score, evidence: [] })) }],
      },
    });
    const run = (kase: ReturnType<typeof sessionCase>, extra: Partial<Parameters<typeof runCase>[0]>) =>
      runCase({ ...base, trials: 3, fixturesDir: fixtures.dir, kase, queryFnFor: () => createFakeQueryFn(sessionScript()), ...extra });

    it("roda uma tentativa quando a primeira passa", async () => {
      const result = await run(sessionCase(), { adaptive: true });
      expect(result.trials).toHaveLength(1);
      expect(result.passRate).toBe(1);
    });

    it("sobe para todas as tentativas quando a primeira reprova", async () => {
      const result = await run(sessionCase(), { adaptive: true, queryFnFor: () => createFakeQueryFn([[{ result: "error_during_execution" }]]) });
      expect(result.trials).toHaveLength(3);
    });

    it("sobe quando o juiz fica no limite e não sobe com folga", async () => {
      expect((await run(judgeCase(), { adaptive: true, judge: fakeJudge([3, 3, 3]) })).trials).toHaveLength(3);
      expect((await run(judgeCase(), { adaptive: true, judge: fakeJudge([4, 4, 3]) })).trials).toHaveLength(1);
    });

    it("caso crítico roda todas as tentativas mesmo aprovado", async () => {
      expect((await run(sessionCase({ critical: true }), { adaptive: true })).trials).toHaveLength(3);
    });

    it("sem adaptive roda todas as tentativas", async () => {
      expect((await run(sessionCase(), {})).trials).toHaveLength(3);
    });
  });

  it("roda todos os casos da suíte", async () => {
    const kases = [sessionCase({ id: "a-case" }), sessionCase({ id: "b-case" })];
    const result = await runSuite({ ...base, trials: 1, fixturesDir: fixtures.dir, cases: kases, concurrency: 1, queryFnFor: () => createFakeQueryFn(sessionScript()) });
    expect(result.cases.map((c) => c.trials[0]?.status)).toEqual(["passed", "passed"]);
  });
});
