import type { QueryClient } from "@tanstack/react-query";
import type { ChatRequest, ConversationResponse } from "@tino/core";
import { apiBase, checkOk, postJson, serverReason } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { makeAnswer, type pickedNow } from "./answered-by.ts";
import { applyChatEvent, readChatStream, startTurn, turnText } from "./chat-stream.ts";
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

const requestStop = (key: string) => postJson("/api/chat/stop", key ? { courseId: key } : {});

/** O turno desta janela para na hora e `sendTurn` avisa o servidor; o que só roda no servidor some quando ele confirma. */
export async function stopTurn(key: string, queryClient: QueryClient) {
  const controller = controllers.get(key);
  if (controller) return controller.abort();
  await requestStop(key).catch(() => {});
  await queryClient.invalidateQueries({ queryKey: queryKeys.conversation, refetchType: "all" });
}

/**
 * Devolve a frase do servidor quando ele recusa a mensagem e diz o motivo (outra ainda roda, texto longo demais, não deu para salvar); senão, `null`.
 * `wanted`: a escolha do seletor no envio, só com a flag ligada; sem ela, nada de quem respondeu é guardado. */
export async function sendTurn(
  key: string,
  queryClient: QueryClient,
  message: string,
  context: ChatRequest["context"],
  baseline: number,
  wanted: ReturnType<typeof pickedNow> | null = null,
): Promise<string | null> {
  if (controllers.has(key)) return null;
  const abort = new AbortController();
  controllers.set(key, abort);
  setTurn(key, startTurn(message, baseline, Date.now()));
  let refused: string | null = null;
  const request: ChatRequest = { message, ...(context ? { context } : {}) };
  const draftKey = chatDraftKey(context?.courseId);
  /** O servidor respondeu com um erro, sem abrir o turno. */
  let reached = false;
  try {
    const response = await fetch(`${apiBase()}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: abort.signal,
    });
    if (!response.ok || !response.body) {
      reached = true;
      refused = await checkOk(response).then(() => null, serverReason);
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
      // Quando o servidor nem respondeu, o que falha é a ligação com o próprio Tino, não com o provedor.
      const failure = reached ? ({ kind: "unknown", message: text } as const) : ({ kind: "network", message: text, tino: true } as const);
      if (!refused) setTurn(key, (current) => current && { ...current, lost: !reached, error: current.error ?? failure });
    }
  } finally {
    controllers.delete(key);
  }
  const interrupted = abort.signal.aborted;
  setTurn(key, (current) => (refused ? null : current && { ...current, running: false, status: null, interrupted }));
  let finished = getTurn(key);
  if (interrupted) {
    try {
      await requestStop(key);
    } catch (error) {
      // O pedido de parar não chegou: o turno pode continuar lá.
      if (getTurn(key) === finished) {
        setTurn(key, (current) => current && { ...current, interrupted: false, lost: true, error: { kind: "network", tino: true, message: error instanceof Error ? error.message : String(error) } });
        finished = getTurn(key);
      }
    }
  }

  // O turno local só some depois que a conversa gravada chegou, para a mensagem não piscar.
  // refetchType "all": com a tela fechada a consulta está inativa e só seria marcada como velha.
  await queryClient.invalidateQueries({ queryKey: queryKeys.conversation, refetchType: "all" });
  if (!finished || getTurn(key) !== finished || finished.unsaved) return refused;
  // Com erro ou parado, só fica quando a pergunta não chegou a ser gravada: assim ainda dá para tentar de novo.
  const saved = queryClient.getQueryData<ConversationResponse>(key ? [...queryKeys.conversation, key] : queryKeys.conversation);
  const recorded = saved?.entries.slice(finished.baseline) ?? [];
  // Parado, o `done` não chega: pergunta gravada sem a resposta quer dizer que o texto da tela não foi salvo.
  if (finished.interrupted && turnText(finished).trim() !== "" && recorded.length > 0 && !recorded.some((entry) => entry.role === "assistant")) {
    setTurn(key, { ...finished, unsaved: true });
    return refused;
  }
  if ((!finished.error && !finished.interrupted) || recorded.length > 0) setTurn(key, null);
  return refused;
}
