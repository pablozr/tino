import type { QueryClient } from "@tanstack/react-query";
import type { ChatRequest } from "@tino/core";
import { apiBase } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { applyChatEvent, readChatStream, startTurn } from "./chat-stream.ts";

type Turn = ReturnType<typeof startTurn>;

/** Os turnos em andamento ficam fora das telas, por conversa (a geral usa a chave vazia, que nunca é id de curso válido; o estudo usa o id do curso), para sobreviver à troca de aba. */
const turns = new Map<string, Turn>();
const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();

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

export async function sendTurn(key: string, queryClient: QueryClient, message: string, context: ChatRequest["context"], baseline: number) {
  if (controllers.has(key)) return;
  const abort = new AbortController();
  controllers.set(key, abort);
  setTurn(key, startTurn(message, baseline, Date.now()));
  const request: ChatRequest = { message, ...(context ? { context } : {}) };
  let failed = false;
  try {
    const response = await fetch(`${apiBase()}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: abort.signal,
    });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    for await (const event of readChatStream(response.body)) setTurn(key, (current) => current && applyChatEvent(current, event, Date.now()));
  } catch (error) {
    failed = !abort.signal.aborted;
    if (failed) {
      const text = error instanceof Error ? error.message : String(error);
      setTurn(key, (current) => current && { ...current, running: false, error: { kind: "network", message: text } });
    }
  } finally {
    controllers.delete(key);
  }
  // O turno local só some depois que a conversa gravada chegou, para a mensagem não piscar.
  // refetchType "all": com a tela fechada a consulta está inativa e só seria marcada como velha.
  await queryClient.invalidateQueries({ queryKey: queryKeys.conversation, refetchType: "all" });
  if (!failed) setTurn(key, null);
}
