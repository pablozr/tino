import { useQueryClient } from "@tanstack/react-query";
import type { ChatRequest, ConversationEntry } from "@tino/core";
import { useRef, useState } from "react";
import { apiBase } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { applyChatEvent, readChatStream, startTurn } from "./chat-stream.ts";

export function useChat() {
  const queryClient = useQueryClient();
  const [turn, setTurn] = useState<ReturnType<typeof startTurn> | null>(null);
  const controller = useRef<AbortController | null>(null);

  async function send(message: string, context: ChatRequest["context"], baseline: number) {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setTurn(startTurn(message, baseline, Date.now()));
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
      for await (const event of readChatStream(response.body)) setTurn((current) => current && applyChatEvent(current, event, Date.now()));
    } catch (error) {
      failed = !abort.signal.aborted;
      if (failed) {
        const message = error instanceof Error ? error.message : String(error);
        setTurn((current) => current && { ...current, running: false, error: { kind: "network", message } });
      }
    } finally {
      controller.current = null;
    }
    // O turno local só some depois que a conversa gravada chegou, para a mensagem não piscar.
    await queryClient.invalidateQueries({ queryKey: queryKeys.conversation });
    if (!failed) setTurn(null);
  }

  function retry(entries: ConversationEntry[], context: ChatRequest["context"]) {
    const last = entries.findLast((entry) => entry.role === "user");
    if (last) void send(last.text, context, entries.length);
  }

  return { turn, send, retry, stop: () => controller.current?.abort() };
}
