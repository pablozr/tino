import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { TutorEvent } from "@tino/core";

/** Só o texto do agente principal vira evento; ferramentas emitem os próprios eventos de ação e status. */
export function mapSdkMessage(message: SDKMessage): TutorEvent[] {
  if (message.type !== "assistant" || message.parent_tool_use_id !== null) return [];
  return message.message.content.flatMap((block) => (block.type === "text" && block.text.trim() !== "" ? [{ type: "text" as const, text: block.text }] : []));
}
