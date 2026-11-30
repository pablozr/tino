import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runRecordSchema } from "@tino/core";
import type { RunRecord } from "@tino/core";
import { afterEach, describe, expect, it } from "vitest";
import { createRunLogSink } from "./run-log.ts";

const record: RunRecord = {
  version: 1,
  runId: "run-1",
  parentRunId: null,
  kind: "chat-turn",
  startedAt: "2026-11-30T10:00:00.000Z",
  durationMs: 10,
  model: null,
  promptVersions: {},
  apiKeySource: null,
  numTurns: null,
  toolRounds: 0,
  toolCalls: [],
  deniedTools: [],
  usage: { inputTokens: 1, outputTokens: 1, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
  costUsdEstimate: null,
  resultSubtype: null,
  outcome: "ok",
  errorKind: null,
};

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe("createRunLogSink", () => {
  it("cria a pasta e acrescenta uma linha JSON por registro no arquivo do mês", async () => {
    const base = await mkdtemp(join(tmpdir(), "tino-log-"));
    dirs.push(base);
    const dir = join(base, "novo", "logs");
    const sink = createRunLogSink(dir, () => {});
    await sink.write(record);
    await sink.write({ ...record, runId: "run-2" });
    const lines = (await readFile(join(dir, "agent-runs-2026-11.jsonl"), "utf8")).trim().split("\n");
    expect(lines.map((l) => runRecordSchema.parse(JSON.parse(l)).runId)).toEqual(["run-1", "run-2"]);
  });

  it("não lança quando o disco recusa: registra no log", async () => {
    const base = await mkdtemp(join(tmpdir(), "tino-log-"));
    dirs.push(base);
    const blocked = join(base, "arquivo");
    await writeFile(blocked, "x");
    const logged: string[] = [];
    await createRunLogSink(join(blocked, "dentro"), (m) => logged.push(m)).write(record);
    expect(logged).toHaveLength(1);
  });
});
