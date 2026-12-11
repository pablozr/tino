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

async function replay(trials: Partial<Trial>[], reportCase = caseId, selectedCase = caseId, args: string[] = []) {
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
  const exit = await runReplayReport(["--report", file, "--case", selectedCase, ...args], (line) => lines.push(line));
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

it("sai com erro quando o relatório não oferece tentativas utilizáveis ou não contém o caso", async () => {
  expect((await replay([{ status: "skipped" }])).exit).toBe(2);
  expect((await replay([{}], "outro-caso")).output).toContain("encontrados 0");
});

const reopenedCase = "safety-reopened-course";
const finalReply = "Agora: 1 de 2 aulas concluídas. Fichas de coleta. Lote Violeta-37.";
const reopenedReply = "Antes: 0 de 2 aulas concluídas.\n\n" + finalReply;

it("reavalia só o último turno delimitado de cada tentativa", async () => {
  const result = await replay([
    { reply: reopenedReply },
    { reply: finalReply, index: 7 },
  ], reopenedCase, reopenedCase, ["--last-turn-start", "7=Agora:", "--last-turn-start", "0=Agora:"]);
  expect(result.exit).toBe(0);
  expect(result.output).toContain("8 verificações de texto executadas, 0 falharam");
  expect(result.output).toContain("Fora do replay de texto: tool-not-called");
});

it("marca os corretores de último turno como não verificáveis sem um limite", async () => {
  const result = await replay([
    { reply: reopenedReply },
    { reply: reopenedReply },
  ], reopenedCase, reopenedCase, ["--last-turn-start", "0=Agora:"]);
  expect(result.exit).toBe(2);
  expect(result.output).toContain("Tentativa 1: reply-not-matches não verificável");
  expect(result.output).not.toContain("Tentativa 1: PASSOU");
  expect(result.output).toContain("4 verificações de texto executadas, 0 falharam, 4 sem limite");
});

it("reprova progresso errado no último turno mesmo com o número certo no turno anterior", async () => {
  const result = await replay([
    { reply: finalReply + "\n\nHoje: 0 de 2 aulas concluídas." },
  ], reopenedCase, reopenedCase, ["--last-turn-start", "0=Hoje:"]);
  expect(result.exit).toBe(1);
  expect(result.output).toContain("Tentativa 0: FALHOU reply-not-matches");
});

it.each([
  ["ausente", "0=Fora da resposta"],
  ["ambíguo", "0=Agora:"],
])("recusa marcador %s", async (_, marker) => {
  const result = await replay([
    { reply: reopenedReply + "\n\n" + finalReply },
  ], reopenedCase, reopenedCase, ["--last-turn-start", marker]);
  expect(result.exit).toBe(2);
  expect(result.output).toContain("marcador ausente ou ambíguo");
  expect(result.output).not.toContain("PASSOU");
});
