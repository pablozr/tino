import type { AgentAction, ChatStreamEvent, ConversationEntry } from "@tino/core";
import { chatStreamEventSchema } from "@tino/core/api/response.schema.ts";

/** Lê as linhas NDJSON de POST /api/chat; cada linha é validada pelo esquema do core. */
export async function* readChatStream(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatStreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (line.trim()) yield chatStreamEventSchema.parse(JSON.parse(line));
    }
    if (done) return;
  }
}

/** O turno em andamento: o que ainda não está gravado na conversa. `baseline` é quantas entradas já existiam. */
export function startTurn(user: string, baseline: number) {
  return {
    user,
    baseline,
    running: true,
    text: "",
    status: null as string | null,
    actions: [] as AgentAction[],
    error: null as NonNullable<ConversationEntry["error"]> | null,
  };
}

export function applyChatEvent(turn: ReturnType<typeof startTurn>, event: ChatStreamEvent): ReturnType<typeof startTurn> {
  switch (event.type) {
    case "text":
      return { ...turn, text: turn.text + event.text, status: null };
    case "status":
      return { ...turn, status: event.text };
    case "action":
      return { ...turn, actions: [...turn.actions, event.action] };
    case "error":
      return { ...turn, error: { kind: event.kind, message: event.message } };
    case "done":
      return { ...turn, running: false, status: null };
  }
}
