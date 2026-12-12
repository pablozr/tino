import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { RuntimeEvent } from "../model-runtime.ts";

export function normalizeClaudeEvent(message: SDKMessage): RuntimeEvent | undefined {
  if (message.type === "system" && message.subtype === "init") {
    return { kind: "start", apiKeySource: message.apiKeySource, model: message.model };
  }
  if (message.type === "stream_event" && message.parent_tool_use_id === null && message.event.type === "content_block_delta") {
    const { delta } = message.event;
    if (delta.type === "text_delta") return { kind: "text-delta", text: delta.text };
    if (delta.type === "thinking_delta") return { kind: "thinking-delta", text: delta.thinking };
  }
  if (message.type === "assistant") {
    const blocks: Extract<RuntimeEvent, { kind: "assistant" }>["blocks"] = [];
    for (const block of message.message.content) {
      if (block.type === "text") blocks.push({ kind: "text", text: block.text });
      if (block.type === "tool_use") blocks.push({ kind: "tool-call", id: block.id, name: block.name, input: block.input });
    }
    return { kind: "assistant", topLevel: message.parent_tool_use_id === null, model: message.message.model, ...(message.error ? { error: message.error } : {}), blocks };
  }
  if (message.type === "user" && Array.isArray(message.message.content)) {
    const results = message.message.content.flatMap((block) =>
      block.type === "tool_result" ? [{ id: block.tool_use_id, ok: block.is_error !== true, content: block.content }] : [],
    );
    return { kind: "tool-results", topLevel: message.parent_tool_use_id === null, results };
  }
  if (message.type === "result") {
    const cumulativeUsage = { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 };
    for (const usage of Object.values(message.modelUsage)) {
      cumulativeUsage.inputTokens += usage.inputTokens;
      cumulativeUsage.outputTokens += usage.outputTokens;
      cumulativeUsage.cacheReadInputTokens += usage.cacheReadInputTokens;
      cumulativeUsage.cacheCreationInputTokens += usage.cacheCreationInputTokens;
    }
    return {
      kind: message.subtype === "success" && !message.is_error ? "end" : "error",
      subtype: message.subtype,
      message: "errors" in message ? message.errors.join("; ") : message.result,
      structured: message.subtype === "success" ? message.structured_output : undefined,
      numTurns: message.num_turns,
      deniedTools: message.permission_denials.map((denial) => denial.tool_name),
      cumulativeCostUsd: message.total_cost_usd,
      cumulativeUsage,
    };
  }
  return undefined;
}
