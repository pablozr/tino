import type { QueryClient } from "@tanstack/react-query";
import type { ChatRequest } from "@tino/core";
import { apiBase } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { makeAnswer, type pickedNow } from "./answered-by.ts";
import { applyChatEvent, readChatStream, startTurn } from "./chat-stream.ts";
import { chatDraftKey, keepDraft, readDraft } from "./draftStore.ts";

type Turn = ReturnType<typeof startTurn>;

/** Os turnos em andamento ficam fora das telas, por conversa (a geral usa a chave vazia, que nunca é id de curso válido; o estudo usa o id do curso), para sobreviver à troca de aba. */
const turns = new Map<string, Turn>();
const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();
/** Card 247: quem respondeu, por conversa e hora da resposta gravada. Só nesta sessão. */
const answers = new Map<string, ReturnType<typeof makeAnswer>>();

export function answerFor(key: string, at: string) {
  return answers.get(`${key}\n${at}`);
}

function setTurn(key: string, next: Turn | null | ((current: Turn | null) => Turn | null)) {
  const value = typeof next === "function" ? next(turns.get(key) ?? null) : next;
  if (value) turns.set(key, value);
  else turns.delete(key);
  for (const listener of listeners) listener();
}

export function subscribeTurns(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function getTurn(key: string): Turn | null {
  return turns.get(key) ?? null;
}

export function stopTurn(key: string) {
  controllers.get(key)?.abort();
}

/** `wanted`: a escolha do seletor no envio, só com a flag ligada; sem ela, nada de quem respondeu é guardado. */
export async function sendTurn(
  key: string,
  queryClient: QueryClient,
  message: string,
  context: ChatRequest["context"],
  baseline: number,
  wanted: ReturnType<typeof pickedNow> | null = null,
) {
  if (controllers.has(key)) return;
  const abort = new AbortController();
  controllers.set(key, abort);
  setTurn(key, startTurn(message, baseline, Date.now()));
  const request: ChatRequest = { message, ...(context ? { context } : {}) };
  const draftKey = chatDraftKey(context?.courseId);
  let refused = false;
  try {
    const response = await fetch(`${apiBase()}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: abort.signal,
    });
    if (!response.ok || !response.body) {
      refused = true;
      throw new Error(`HTTP ${response.status}`);
    }
    for await (const event of readChatStream(response.body)) {
      if (abort.signal.aborted) break;
      // O servidor só manda outra coisa que não erro depois de gravar a mensagem: aí o rascunho pode ir embora.
      if (event.type !== "error" && readDraft(draftKey).trim() === message) keepDraft(draftKey, "");
      setTurn(key, (current) => current && applyChatEvent(current, event, Date.now()));
      if (event.type === "done") {
        if (wanted && (event.engine || event.model)) answers.set(`${key}\n${event.entry.at}`, makeAnswer(event.engine, event.model, wanted));
        break;
      }
    }
    const turn = getTurn(key);
    if (!abort.signal.aborted && turn?.running && !turn.error) throw new Error("A conexão terminou antes do fim da resposta.");
  } catch (error) {
    if (!abort.signal.aborted) {
      const text = error instanceof Error ? error.message : String(error);
      // Fora a recusa do servidor, o que falha aqui é a ligação com o próprio Tino, não com o provedor.
      const lost = refused ? ({ kind: "unknown", message: text } as const) : ({ kind: "network", message: text, tino: true } as const);
      setTurn(key, (current) => current && { ...current, error: current.error ?? lost });
    }
  } finally {
    controllers.delete(key);
  }
  const interrupted = abort.signal.aborted;
  setTurn(key, (current) => current && { ...current, running: false, status: null, interrupted });
  const finished = getTurn(key);

  // O turno local só some depois que a conversa gravada chegou, para a mensagem não piscar.
  // refetchType "all": com a tela fechada a consulta está inativa e só seria marcada como velha.
  await queryClient.invalidateQueries({ queryKey: queryKeys.conversation, refetchType: "all" });
  if (finished && !finished.error && !finished.interrupted && getTurn(key) === finished) setTurn(key, null);
}
