import { useQueryClient } from "@tanstack/react-query";
import type { ChatRequest, ConversationEntry } from "@tino/core";
import type { EnginesResponse } from "@tino/core";
import { useMemo, useSyncExternalStore } from "react";
import { queryKeys } from "../api/query-keys.ts";
import { flags } from "../flags.ts";
import { pickedNow } from "./answered-by.ts";
import { currentWish } from "./modelChoice.ts";
import { visibleTurn } from "./chat-stream.ts";
import { useConversation } from "./useConversation.ts";
import { answerFor, getTurn, sendTurn, stopTurn, subscribeTurns } from "./chat-turns.ts";

/** `courseId` escolhe a conversa: sem ele, a geral; com ele, o chat do estudo. */
export function useChat(courseId?: string) {
  const queryClient = useQueryClient();
  const key = courseId ?? "";
  const conversation = useConversation(courseId);
  const local = useSyncExternalStore(subscribeTurns, () => getTurn(key));
  const turn = useMemo(() => visibleTurn(local, conversation.data), [local, conversation.data]);

  function send(message: string, context: ChatRequest["context"], baseline: number) {
    const engines = queryClient.getQueryData<EnginesResponse>(queryKeys.engines)?.engines;
    const wanted = flags.enginePicker ? pickedNow(currentWish(), engines) : null;
    return sendTurn(key, queryClient, message, context, baseline, wanted);
  }

  /** Um turno que falhou ou foi parado refaz a própria pergunta. */
  function retry(entries: ConversationEntry[], context: ChatRequest["context"]) {
    const text = turn?.user ?? entries.findLast((entry) => entry.role === "user")?.text;
    if (!text) return;
    // Pergunta salva e sem resposta: o servidor não a grava de novo, e o turno aparece no lugar dela.
    const last = entries.at(-1);
    const saved = last?.role === "user" && last.text === text;
    void send(text, context, saved ? entries.length - 1 : entries.length);
  }

  return { turn, send, retry, stop: () => void stopTurn(key, queryClient), answer: (at: string) => answerFor(key, at) };
}
