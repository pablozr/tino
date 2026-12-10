import { useQueryClient } from "@tanstack/react-query";
import type { ChatRequest, ConversationEntry } from "@tino/core";
import { useSyncExternalStore } from "react";
import { getTurn, sendTurn, stopTurn, subscribeTurns } from "./chat-turns.ts";

/** `courseId` escolhe a conversa: sem ele, a geral; com ele, o chat do estudo. */
export function useChat(courseId?: string) {
  const queryClient = useQueryClient();
  const key = courseId ?? "geral";
  const turn = useSyncExternalStore(subscribeTurns, () => getTurn(key));

  function send(message: string, context: ChatRequest["context"], baseline: number) {
    return sendTurn(key, queryClient, message, context, baseline);
  }

  function retry(entries: ConversationEntry[], context: ChatRequest["context"]) {
    const last = entries.findLast((entry) => entry.role === "user");
    if (last) void send(last.text, context, entries.length);
  }

  return { turn, send, retry, stop: () => stopTurn(key) };
}
