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


type StepKind = Extract<ChatStreamEvent, { type: "step_start" }>["kind"];
type TurnStep = { id: string; kind: StepKind; label: string; detail?: string; ok?: boolean; ms?: number };

/** O turno em andamento: o que ainda não está gravado na conversa. `baseline` é quantas entradas já existiam. */
export function startTurn(user: string, baseline: number, nowMs: number) {
  return {
    user,
    baseline,
    running: true,
    text: "",
    draft: "",
    thinking: "",
    steps: [] as TurnStep[],
    startedAt: nowMs,
    lastActivityAt: nowMs,
    status: null as string | null,
    actions: [] as AgentAction[],
    error: null as NonNullable<ConversationEntry["error"]> | null,
  };
}

type Turn = ReturnType<typeof startTurn>;

/** O texto a mostrar: blocos completos mais o rascunho que ainda chega. */
export function turnText(turn: Turn): string {
  return turn.text && turn.draft ? `${turn.text}\n\n${turn.draft}` : turn.text || turn.draft;
}

/** Ocupado: ainda sem resposta, ou com uma ferramenta em andamento. */
export function turnBusy(turn: Turn): boolean {
  return turn.running && (!turnText(turn) || turn.steps.some((step) => step.ok === undefined));
}

export function applyChatEvent(turn: Turn, event: ChatStreamEvent, nowMs: number): Turn {
  switch (event.type) {
    case "text":
      return { ...turn, text: turn.text ? `${turn.text}\n\n${event.text}` : event.text, draft: "", status: null };
    case "text_delta":
      return { ...turn, draft: turn.draft + event.text, status: null };
    case "thinking":
      return { ...turn, thinking: turn.thinking + event.text, lastActivityAt: nowMs };
    case "step_start": {
      const step = { id: event.id, kind: event.kind, label: event.label, ...(event.detail ? { detail: event.detail } : {}) };
      return { ...turn, steps: [...turn.steps, step], lastActivityAt: nowMs };
    }
    case "step_end":
      return {
        ...turn,
        steps: turn.steps.map((step) => (step.id === event.id ? { ...step, ok: event.ok, ms: event.ms } : step)),
        lastActivityAt: nowMs,
      };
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
