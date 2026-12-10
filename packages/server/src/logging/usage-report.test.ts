import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunRecord } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { readRunLogs, renderUsageReport, summarizeRuns } from "./usage-report.ts";

const base: RunRecord = {
  version: 1,
  runId: "r",
  parentRunId: null,
  kind: "chat-turn",
  startedAt: "2026-11-30T10:00:00.000Z",
  durationMs: 10,
  model: "modelo-a",
  promptVersions: {},
  apiKeySource: null,
  numTurns: 1,
  toolRounds: 0,
  toolCalls: [],
  deniedTools: [],
  usage: { inputTokens: 100, outputTokens: 10, cacheReadInputTokens: 1000, cacheCreationInputTokens: 50 },
  costUsdEstimate: 0.01,
  resultSubtype: "success",
  outcome: "ok",
  errorKind: null,
};
const zero = { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 };

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe("summarizeRuns", () => {
  it("agrupa por tipo e modelo e calcula média e mediana", () => {
    const groups = summarizeRuns([
      base,
      { ...base, usage: { ...base.usage, inputTokens: 300 }, costUsdEstimate: 0.03 },
      { ...base, usage: { ...base.usage, inputTokens: 200 }, costUsdEstimate: 0.02 },
      { ...base, usage: { ...base.usage, inputTokens: 1000 }, costUsdEstimate: 0.1 },
      { ...base, kind: "session", model: "modelo-b" },
    ]);
    expect(groups.map((g) => `${g.kind}/${g.model}`)).toEqual(["chat-turn/modelo-a", "session/modelo-b"]);
    const chat = groups[0]!;
    expect(chat.runs).toBe(4);
    expect(chat.tokens.inputTokens).toEqual({ mean: 400, median: 250 });
    expect(chat.cost.total).toBeCloseTo(0.16);
  });

  it("conta à parte a execução sem uso, sem puxar a média para baixo", () => {
    const [group] = summarizeRuns([base, { ...base, usage: zero, outcome: "aborted", costUsdEstimate: null }, { ...base, usage: zero, outcome: "error", errorKind: "unknown" }]);
    expect(group).toMatchObject({ runs: 3, measured: 1, withoutUsage: 2 });
    expect(group!.tokens.inputTokens.mean).toBe(100);
    expect(group!.cost.runs).toBe(1);
  });

  it("agrupa modelo ausente à parte e não quebra com grupo todo zerado", () => {
    const [group] = summarizeRuns([{ ...base, model: null, usage: zero, costUsdEstimate: null }]);
    expect(group).toMatchObject({ model: "(sem modelo)", measured: 0, withoutUsage: 1 });
    expect(group!.tokens.outputTokens).toEqual({ mean: 0, median: 0 });
  });
});

describe("readRunLogs", () => {
  it("lê os arquivos do mês, ignora outros arquivos e conta linhas inválidas", async () => {
    const dir = await mkdtemp(join(tmpdir(), "tino-usage-"));
    dirs.push(dir);
    await writeFile(join(dir, "agent-runs-2026-10.jsonl"), `${JSON.stringify(base)}\n\nnão é json\n${JSON.stringify({ version: 2 })}\n`);
    await writeFile(join(dir, "agent-runs-2026-11.jsonl"), `${JSON.stringify({ ...base, runId: "r2" })}\n`);
    await writeFile(join(dir, "server.log"), "ignorar");
    const result = await readRunLogs(dir);
    expect(result.files).toBe(2);
    expect(result.records.map((r) => r.runId)).toEqual(["r", "r2"]);
    expect(result.invalidLines).toBe(2);
  });

  it("com month lê só o arquivo daquele mês", async () => {
    const dir = await mkdtemp(join(tmpdir(), "tino-usage-"));
    dirs.push(dir);
    await writeFile(join(dir, "agent-runs-2026-10.jsonl"), `${JSON.stringify(base)}
`);
    await writeFile(join(dir, "agent-runs-2026-11.jsonl"), `${JSON.stringify({ ...base, runId: "r2" })}
`);
    const result = await readRunLogs(dir, "2026-11");
    expect(result.files).toBe(1);
    expect(result.records.map((r) => r.runId)).toEqual(["r2"]);
  });

  it("caminho que não é pasta é erro, não relatório vazio", async () => {
    const dir = await mkdtemp(join(tmpdir(), "tino-usage-"));
    dirs.push(dir);
    const file = join(dir, "arquivo");
    await writeFile(file, "x");
    await expect(readRunLogs(file)).rejects.toThrow();
  });

  it("pasta inexistente vira relatório vazio", async () => {
    expect(await readRunLogs(join(tmpdir(), "tino-nao-existe-xyz"))).toEqual({ records: [], files: 0, invalidLines: 0 });
  });
});

describe("renderUsageReport", () => {
  it("avisa que o custo é estimativa e mostra as execuções sem uso", () => {
    const groups = summarizeRuns([base, { ...base, usage: zero, outcome: "aborted" }]);
    const text = renderUsageReport({ dir: "logs", files: 1, invalidLines: 0, groups });
    expect(text).toContain("ESTIMATIVA do SDK");
    expect(text).toContain("1 com uso, 1 sem uso registrado");
    expect(text).toContain("| entrada | 100 | 100 |");
  });

  it("sem registros diz isso", () => {
    expect(renderUsageReport({ dir: "logs", files: 0, invalidLines: 0, groups: [] })).toContain("Nenhum registro encontrado.");
  });
});
