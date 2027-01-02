import type { ActivityStep, AgentAction, ChatStreamEvent, ConversationEntry, ConversationResponse } from "@tino/core";
import { chatStreamEventSchema } from "@tino/core/api/response.schema.ts";

/** Lê as linhas NDJSON de POST /api/chat; cada linha é validada pelo esquema do core. */
export async function* readChatStream(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatStreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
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
  } finally {
    reader.releaseLock();
  }
}

type TurnStep = Omit<ActivityStep, "ok" | "ms"> & Partial<Pick<ActivityStep, "ok" | "ms">> & { id: string };

/** O turno em andamento: o que ainda não está gravado na conversa. `baseline` é quantas entradas já existiam. */
export function startTurn(user: string, baseline: number, nowMs: number) {
  return {
    user,
    baseline,
    running: true,
    interrupted: false,
    text: "",
    draft: "",
    thinking: "",
    steps: [] as TurnStep[],
    startedAt: nowMs,
    lastActivityAt: nowMs,
    status: null as string | null,
    actions: [] as AgentAction[],
    /** `tino`: quem caiu foi a ligação com o servidor do Tino. */
    error: null as (NonNullable<ConversationEntry["error"]> & { tino?: true }) | null,
    /** A conexão caiu sem o fim da resposta: o turno pode continuar no servidor. */
    lost: false,
    /** O texto só existe nesta tela: a gravação dele falhou. */
    unsaved: false,
  };
}

type Turn = ReturnType<typeof startTurn>;

/**
 * O turno a mostrar: o desta janela ou, sem ele, o que segue no servidor (página recarregada, outra aba). O que perdeu a
 * conexão dá lugar ao servidor assim que a pergunta aparece na conversa gravada.
 */
export function visibleTurn(local: Turn | null, saved: ConversationResponse | undefined): Turn | null {
  if (local && !(local.lost && saved && saved.entries.length > local.baseline)) return local;
  if (!saved?.running) return null;
  const { message, startedAt, status } = saved.running;
  const since = saved.entries.findIndex((entry) => entry.at >= startedAt);
  const start = since === -1 ? saved.entries.length : since;
  // Ao tentar de novo, a pergunta sem resposta já estava gravada antes do turno: ele toma o lugar dela.
  const last = saved.entries[start - 1];
  const baseline = last?.role === "user" && last.text === message ? start - 1 : start;
  return { ...startTurn(message, baseline, Date.parse(startedAt)), status };
}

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
      return { ...turn, running: false, status: null, error: event.entry.error ?? turn.error, unsaved: event.unsaved === true && turnText(turn) !== "" };
  }
}
