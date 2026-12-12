import { randomUUID } from "node:crypto";
import type { RuntimeEvent } from "../runtime/model-runtime.ts";
import { runRecordSchema } from "@tino/core";
import type { RunRecord, TutorErrorKind } from "@tino/core";
import { TOOL_PREFIX, WEB_TOOLS } from "../runtime/claude/agent-options.ts";

const USAGE_KEYS = ["inputTokens", "outputTokens", "cacheReadInputTokens", "cacheCreationInputTokens"] as const;
const MEASURED_TOOLS = new Set(["read_study_state", "read_lesson", "search_vault"].map((name) => TOOL_PREFIX + name));

/** Totais já contados de uma query de vida longa: o SDK reporta acumulado, e cada turno grava só a diferença. */
export function newCumulative() {
  return {
    costUsd: 0,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
    turns: 0,
    pendingToolResults: new Map<string, string>(),
  };
}

export function createRunRecorder(opts: {
  kind: RunRecord["kind"];
  model: string | null;
  effort?: RunRecord["effort"];
  promptVersions: Record<string, string>;
  now: () => Date;
  parentRunId?: string | null;
  cumulative?: ReturnType<typeof newCumulative>;
  session?: RunRecord["session"];
}) {
  const runId = randomUUID();
  const startedAt = opts.now();
  const cumulative = opts.cumulative ?? newCumulative();
  const session = opts.session ?? (cumulative.turns === 0 ? "new" : "continued");
  cumulative.turns += 1;
  const toolCalls: RunRecord["toolCalls"] = [];
  const toolResults: NonNullable<RunRecord["toolResults"]> = [];
  const measuredResults = new Set<string>();
  const deniedTools: string[] = [];
  // As ferramentas web não passam por `onToolCall`: o recorder as acompanha pelas mensagens do SDK.
  const webCalls = new Map<string, { name: string; startedAt: number }>();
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
    onMessage(message: RuntimeEvent) {
      if (message.kind === "start") apiKeySource = message.apiKeySource;
      if (message.kind === "assistant" && message.blocks.some((b) => b.kind === "tool-call")) rounds += 1;
      if (message.kind === "assistant") {
        for (const block of message.blocks) {
          if (block.kind !== "tool-call") continue;
          const web = WEB_TOOLS.includes(block.name);
          if (web) webCalls.set(block.id, { name: block.name, startedAt: opts.now().getTime() });
          if ((web || MEASURED_TOOLS.has(block.name)) && !measuredResults.has(block.id)) {
            cumulative.pendingToolResults.set(block.id, web ? block.name : block.name.slice(TOOL_PREFIX.length));
          }
        }
      }
      if (message.kind === "tool-results") {
        for (const block of message.results) {
          const name = cumulative.pendingToolResults.get(block.id);
          if (name !== undefined) {
            const content = block.content ?? "";
            toolResults.push({ name, bytes: Buffer.byteLength(typeof content === "string" ? content : JSON.stringify(content), "utf8") });
            cumulative.pendingToolResults.delete(block.id);
            measuredResults.add(block.id);
          }
          const call = webCalls.get(block.id);
          if (!call) continue;
          webCalls.delete(block.id);
          toolCalls.push({ name: call.name, ok: block.ok, errorCode: block.ok ? null : "tool_error", durationMs: Math.max(0, opts.now().getTime() - call.startedAt) });
        }
      }
      if ((message.kind !== "end" && message.kind !== "error") || resultSubtype !== null) return;
      numTurns = message.numTurns;
      resultSubtype = message.subtype;
      for (const denial of message.deniedTools) if (!deniedTools.includes(denial)) deniedTools.push(denial);
      if (message.cumulativeCostUsd !== null) {
        costUsd = Math.max(0, message.cumulativeCostUsd - cumulative.costUsd);
        cumulative.costUsd = message.cumulativeCostUsd;
      }
      for (const key of USAGE_KEYS) {
        const total = message.cumulativeUsage[key];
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
        ...(opts.effort ? { effort: opts.effort } : {}),
        promptVersions: opts.promptVersions,
        apiKeySource,
        numTurns,
        toolRounds: rounds,
        session,
        toolResults,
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
}
