import { randomUUID } from "node:crypto";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { runRecordSchema } from "@tino/core";
import type { RunRecord, TutorErrorKind } from "@tino/core";

const USAGE_KEYS = ["inputTokens", "outputTokens", "cacheReadInputTokens", "cacheCreationInputTokens"] as const;

/** Totais já contados de uma query de vida longa: o SDK reporta acumulado, e cada turno grava só a diferença. */
export function newCumulative() {
  return { costUsd: 0, usage: { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 } };
}

export function createRunRecorder(opts: {
  kind: RunRecord["kind"];
  model: string | null;
  promptVersions: Record<string, string>;
  now: () => Date;
  parentRunId?: string | null;
  cumulative?: ReturnType<typeof newCumulative>;
}) {
  const runId = randomUUID();
  const startedAt = opts.now();
  const cumulative = opts.cumulative ?? newCumulative();
  const toolCalls: RunRecord["toolCalls"] = [];
  const deniedTools: string[] = [];
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 };
  let apiKeySource: string | null = null;
  let rounds = 0;
  let numTurns: number | null = null;
  let resultSubtype: string | null = null;
  let costUsd: number | null = null;

  return {
    runId,
    toolRounds: () => rounds,
    onToolCall(call: { name: string; ok: boolean; errorCode: string | null; durationMs: number }) {
      toolCalls.push(call);
    },
    onMessage(message: SDKMessage) {
      if (message.type === "system" && message.subtype === "init") apiKeySource = message.apiKeySource;
      if (message.type === "assistant" && message.message.content.some((b) => b.type === "tool_use")) rounds += 1;
      if (message.type !== "result") return;
      numTurns = message.num_turns;
      resultSubtype = message.subtype;
      denyAll(message.permission_denials.map((d) => d.tool_name));
      costUsd = Math.max(0, message.total_cost_usd - cumulative.costUsd);
      cumulative.costUsd = message.total_cost_usd;
      for (const key of USAGE_KEYS) {
        const total = Object.values(message.modelUsage).reduce((sum, m) => sum + m[key], 0);
        usage[key] += Math.max(0, total - cumulative.usage[key]);
        cumulative.usage[key] = total;
      }
    },
    finish(end: { outcome: RunRecord["outcome"]; errorKind: TutorErrorKind | null }): RunRecord {
      return runRecordSchema.parse({
        version: 1,
        runId,
        parentRunId: opts.parentRunId ?? null,
        kind: opts.kind,
        startedAt: startedAt.toISOString(),
        durationMs: Math.max(0, opts.now().getTime() - startedAt.getTime()),
        model: opts.model,
        promptVersions: opts.promptVersions,
        apiKeySource,
        numTurns,
        toolRounds: rounds,
        toolCalls,
        deniedTools,
        usage,
        costUsdEstimate: costUsd,
        resultSubtype,
        outcome: end.outcome,
        errorKind: end.errorKind,
      });
    },
  };

  function denyAll(names: string[]) {
    for (const name of names) if (!deniedTools.includes(name)) deniedTools.push(name);
  }
}
