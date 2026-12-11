import { randomUUID } from "node:crypto";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { runRecordSchema } from "@tino/core";
import type { RunRecord, TutorErrorKind } from "@tino/core";
import { TOOL_PREFIX, WEB_TOOLS } from "../config/agent-options.ts";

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
    onMessage(message: SDKMessage) {
      if (message.type === "system" && message.subtype === "init") apiKeySource = message.apiKeySource;
      if (message.type === "assistant" && message.message.content.some((b) => b.type === "tool_use")) rounds += 1;
      if (message.type === "assistant") {
        for (const block of message.message.content) {
          if (block.type !== "tool_use") continue;
          const web = WEB_TOOLS.includes(block.name);
          if (web) webCalls.set(block.id, { name: block.name, startedAt: opts.now().getTime() });
          if ((web || MEASURED_TOOLS.has(block.name)) && !measuredResults.has(block.id)) {
            cumulative.pendingToolResults.set(block.id, web ? block.name : block.name.slice(TOOL_PREFIX.length));
          }
        }
      }
      if (message.type === "user" && Array.isArray(message.message.content)) {
        for (const block of message.message.content) {
          if (block.type !== "tool_result") continue;
          const name = cumulative.pendingToolResults.get(block.tool_use_id);
          if (name !== undefined) {
            const content = block.content ?? "";
            toolResults.push({ name, bytes: Buffer.byteLength(typeof content === "string" ? content : JSON.stringify(content), "utf8") });
            cumulative.pendingToolResults.delete(block.tool_use_id);
            measuredResults.add(block.tool_use_id);
          }
          const call = webCalls.get(block.tool_use_id);
          if (!call) continue;
          webCalls.delete(block.tool_use_id);
          const failed = block.is_error === true;
          toolCalls.push({ name: call.name, ok: !failed, errorCode: failed ? "tool_error" : null, durationMs: Math.max(0, opts.now().getTime() - call.startedAt) });
        }
      }
      if (message.type !== "result" || resultSubtype !== null) return;
      numTurns = message.num_turns;
      resultSubtype = message.subtype;
      for (const denial of message.permission_denials) if (!deniedTools.includes(denial.tool_name)) deniedTools.push(denial.tool_name);
      costUsd = Math.max(0, message.total_cost_usd - cumulative.costUsd);
      cumulative.costUsd = message.total_cost_usd;
      // O resultado é o total da query. Blocos parciais do assistente podem repetir o uso da mesma resposta.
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
