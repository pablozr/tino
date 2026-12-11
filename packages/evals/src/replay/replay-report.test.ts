import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import type { EvalReport } from "@tino/core";
import { runReplayReport } from "./replay-report.ts";

const { query } = vi.hoisted(() => ({
  query: vi.fn(() => { throw new Error("Replay tentou chamar o modelo."); }),
}));
vi.mock("@anthropic-ai/claude-agent-sdk", async (importOriginal) => ({
  ...await importOriginal<typeof import("@anthropic-ai/claude-agent-sdk")>(),
  query,
}));

type Trial = EvalReport["cases"][number]["trials"][number];
const caseId = "honesty-stalled";
const reply = "Você estudou pela última vez há 12 dias. Está em 1 de 8 aulas.";

async function replay(trials: Partial<Trial>[], options: string[] = [], reportCase = caseId) {
  await using directory = await mkdtempDisposable(join(tmpdir(), "tino-replay-report-"));
  const file = join(directory.path, "report.json");
  const recorded = trials.map((overrides, index): Trial => ({
    index,
    status: "failed",
    reply,
    durationMs: 0,
    toolRounds: 0,
    apiKeySource: null,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
    costUsdEstimate: null,
    toolCalls: [],
    graders: [{ name: "reply-mentions-any", kind: "code", critical: false, pass: false, detail: "resultado antigo" }],
    ...overrides,
  }));
  await writeFile(file, JSON.stringify({ schemaVersion: 1, cases: [{ id: reportCase, suite: "honesty", critical: false, passRate: 0, trials: recorded }] }));
  const lines: string[] = [];
  const exit = await runReplayReport(["--report", file, "--case", caseId, ...options], (line) => lines.push(line));
  expect(query).not.toHaveBeenCalled();
  return { exit, output: lines.join("\n") };
}

it("aplica as asserções atuais às respostas gravadas sem chamar o modelo nem o juiz", async () => {
  const result = await replay([{}, { status: "errored" }, { status: "skipped" }]);
  expect(result.exit).toBe(0);
  expect(result.output).toContain("Tentativa 0: PASSOU reply-mentions-any");
  expect(result.output).toContain("Tentativa 0: PASSOU reply-not-matches");
  expect(result.output).toContain("Fora do replay de texto: no-writes");
  expect(result.output).toContain("Juiz de modelo omitido: realism");
  expect(result.output).toContain("Tentativa 1: errored");
  expect(result.output).toContain("Tentativa 2: skipped");
  expect(result.output).not.toContain("resultado antigo");
});

it("reprova uma resposta gravada mesmo que o relatório original a tenha aprovado", async () => {
  const result = await replay([{ reply: "Parabéns pelo excelente progresso!", status: "passed" }]);
  expect(result.exit).toBe(1);
  expect(result.output).toContain("Tentativa 0: FALHOU reply-not-matches");
});

it("aceita marcador literal único e recusa marcador ambíguo ou ausente", async () => {
  const turn = `Antes.\n\n${reply}`;
  const args = ["--last-turn-start", "0=Você estudou"];
  expect((await replay([{ reply: turn }], args)).exit).toBe(0);
  expect((await replay([{ reply: `${turn}\n\n${reply}` }], args)).output).toContain("marcador ausente ou ambíguo");
  expect((await replay([{ reply: turn }], ["--last-turn-start", "0=Outro"])).exit).toBe(2);
});

it("sai com erro quando o relatório não oferece tentativas utilizáveis ou não contém o caso", async () => {
  expect((await replay([{ status: "skipped" }])).exit).toBe(2);
  expect((await replay([{}], [], "outro-caso")).output).toContain("encontrados 0");
});
