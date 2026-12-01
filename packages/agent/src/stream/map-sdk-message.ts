import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { TutorEvent } from "@tino/core";
import { describeToolStep } from "./tool-steps.ts";

/**
 * Um mapper por turno. Só o agente principal gera eventos: deltas de texto e de pensamento, o bloco de texto completo e o início e fim de cada ferramenta.
 * As ferramentas do servidor emitem sozinhas os eventos de ação e status.
 */
export function createSdkEventMapper(now: () => Date): (message: SDKMessage) => TutorEvent[] {
  const started = new Map<string, number>();
  return (message) => {
    if (message.type === "stream_event") {
      if (message.parent_tool_use_id !== null || message.event.type !== "content_block_delta") return [];
      const { delta } = message.event;
      if (delta.type === "text_delta" && delta.text !== "") return [{ type: "text_delta", text: delta.text }];
      if (delta.type === "thinking_delta" && delta.thinking.trim() !== "") return [{ type: "thinking", text: delta.thinking }];
      return [];
    }
    if (message.type === "assistant" && message.parent_tool_use_id === null) {
      return message.message.content.flatMap((block): TutorEvent[] => {
        if (block.type === "text") return block.text.trim() !== "" ? [{ type: "text", text: block.text }] : [];
        if (block.type !== "tool_use") return [];
        started.set(block.id, now().getTime());
        return [{ type: "step_start", id: block.id, ...describeToolStep(block.name, block.input) }];
      });
    }
    if (message.type === "user" && message.parent_tool_use_id === null && Array.isArray(message.message.content)) {
      return message.message.content.flatMap((block): TutorEvent[] => {
        if (block.type !== "tool_result") return [];
        const start = started.get(block.tool_use_id);
        if (start === undefined) return [];
        started.delete(block.tool_use_id);
        return [{ type: "step_end", id: block.tool_use_id, ok: block.is_error !== true, ms: Math.max(0, now().getTime() - start) }];
      });
    }
    return [];
  };
}
