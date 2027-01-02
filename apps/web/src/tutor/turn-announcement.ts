import type { ConversationEntry, Language } from "@tino/core";
import { interruptedReply } from "@tino/core/conversation/conversation.schema.ts";
import { turnText, type startTurn } from "./chat-stream.ts";
import { tutorMessages } from "./messages.ts";

type Turn = ReturnType<typeof startTurn>;

/** O comando dos passos de login, para o botão de copiar. */
export const loginCommand = "claude auth login";

export function replyErrorMessage(error: NonNullable<Turn["error"]>, partial: boolean, language: Language): string {
  const t = tutorMessages[language].error;
  const reason = error.tino ? t.tino : (t.reasons[error.kind] ?? t.reasons.unknown);
  return partial ? t.partial(reason) : t.none(reason);
}

/** A resposta gravada de um turno que foi parado. */
export function isInterrupted({ error }: ConversationEntry): boolean {
  return error?.kind === interruptedReply.kind && error.message === interruptedReply.message;
}

/**
 * O que a região de aviso diz para o leitor de tela: uma frase por mudança de estado do turno, nunca o texto que chega.
 * Sem turno, mantém a frase anterior (o turno some quando a conversa gravada chega); se ele sumiu ainda respondendo,
 * seguia no servidor, e quem diz como acabou é a última mensagem gravada: sem resposta, foi parado.
 */
export function nextAnnouncement(previous: string, turn: Turn | null, language: Language, last?: ConversationEntry): string {
  const t = tutorMessages[language].announce;
  if (!turn) {
    if (previous !== t.responding) return previous;
    if (last?.role !== "assistant" || isInterrupted(last)) return t.stopped;
    if (last.error?.kind === "auth") return t.login;
    return last.error ? replyErrorMessage(last.error, last.text !== "", language) : t.ready;
  }
  if (turn.unsaved) return tutorMessages[language].reply.unsaved;
  if (turn.interrupted) return t.stopped;
  if (turn.error?.kind === "auth") return t.login;
  if (turn.error) return replyErrorMessage(turn.error, turnText(turn) !== "", language);
  return turn.running ? t.responding : t.ready;
}
