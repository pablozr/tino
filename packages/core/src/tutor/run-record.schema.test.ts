import { describe, expect, it } from "vitest";
import { runRecordSchema } from "./run-record.schema.ts";
import type { RunRecord } from "./run-record.types.ts";

const record: RunRecord = {
  version: 1,
  runId: "run-1",
  parentRunId: null,
  kind: "chat-turn",
  startedAt: "2026-11-30T10:00:00.000Z",
  durationMs: 9120,
  model: "claude-sonnet-5",
  promptVersions: { "tutor.system": "3f2a9c1b0d4e" },
  apiKeySource: "none",
  numTurns: 3,
  toolRounds: 1,
  toolCalls: [{ name: "read_study_state", ok: true, errorCode: null, durationMs: 12 }],
  deniedTools: [],
  usage: { inputTokens: 100, outputTokens: 50, cacheReadInputTokens: 0, cacheCreationInputTokens: 10 },
  costUsdEstimate: 0.08,
  resultSubtype: "success",
  outcome: "ok",
  errorKind: null,
};

describe("runRecordSchema", () => {
  it("faz ida e volta por JSON", () => {
    expect(runRecordSchema.parse(JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it("aceita o registro de uma escrita de aula ligada ao turno que a pediu", () => {
    const author = { ...record, runId: "run-2", parentRunId: "run-1", kind: "author" as const, model: null };
    expect(runRecordSchema.safeParse(author).success).toBe(true);
  });

  it("aceita o registro de uma pesquisa ligada ao turno que a pediu", () => {
    const research = { ...record, runId: "run-3", parentRunId: "run-1", kind: "research" as const };
    expect(runRecordSchema.safeParse(research).success).toBe(true);
  });

  it("recusa tipo desconhecido, contagem negativa e erro fora da lista", () => {
    expect(runRecordSchema.safeParse({ ...record, kind: "other" }).success).toBe(false);
    expect(runRecordSchema.safeParse({ ...record, toolRounds: -1 }).success).toBe(false);
    expect(runRecordSchema.safeParse({ ...record, outcome: "error", errorKind: "boom" }).success).toBe(false);
  });
});
