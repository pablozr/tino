import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { TOOL_PREFIX } from "../config/agent-options.ts";

/** Mensagens mínimas do SDK para os testes; o cast fica só aqui. */
const asSdk = (message: object) => message as unknown as SDKMessage;

export const initMessage = (apiKeySource = "none") => asSdk({ type: "system", subtype: "init", apiKeySource, model: "claude-sonnet-test" });

export const assistantText = (text: string, error?: string, usage?: { input_tokens: number; output_tokens: number }) =>
  asSdk({ type: "assistant", parent_tool_use_id: null, ...(error ? { error } : {}), message: { id: "msg_1", usage, content: [{ type: "text", text }] } });

const streamDelta = (delta: object) => asSdk({ type: "stream_event", parent_tool_use_id: null, uuid: "uuid-1", session_id: "session-1", event: { type: "content_block_delta", index: 0, delta } });

export const streamTextDelta = (text: string) => streamDelta({ type: "text_delta", text });

export const streamThinkingDelta = (thinking: string) => streamDelta({ type: "thinking_delta", thinking });

export const rawToolUse = (name: string, input: unknown, id = "toolu_1") =>
  asSdk({ type: "assistant", parent_tool_use_id: null, message: { content: [{ type: "tool_use", id, name, input }] } });

export const assistantToolUse = (name: string, input: unknown, id = "toolu_1") => rawToolUse(`${TOOL_PREFIX}${name}`, input, id);

export const toolResultMessage = (id: string, text: string, isError = false) =>
  asSdk({ type: "user", parent_tool_use_id: null, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: text, ...(isError ? { is_error: true } : {}) }] } });

export function resultMessage(opts: { subtype?: string; cost?: number; usage?: Partial<Record<"inputTokens" | "outputTokens" | "cacheReadInputTokens" | "cacheCreationInputTokens", number>>; structured?: unknown; errors?: string[]; denied?: string[]; numTurns?: number } = {}) {
  const subtype = opts.subtype ?? "success";
  return asSdk({
    type: "result",
    subtype,
    is_error: subtype !== "success",
    result: "",
    ...(opts.structured !== undefined ? { structured_output: opts.structured } : {}),
    ...(opts.errors ? { errors: opts.errors } : {}),
    num_turns: opts.numTurns ?? 1,
    total_cost_usd: opts.cost ?? 0.01,
    modelUsage: { "claude-sonnet-test": { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, ...opts.usage } },
    permission_denials: (opts.denied ?? []).map((tool_name) => ({ tool_name, tool_use_id: "x", tool_input: {} })),
  });
}
