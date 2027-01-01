import type { Language } from "@tino/core";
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

/**
 * O que a região de aviso diz para o leitor de tela: uma frase por mudança de estado do turno, nunca o texto que chega.
 * Sem turno, mantém a frase anterior (o turno some quando a conversa gravada chega); se ele sumiu ainda respondendo,
 * foi parado.
 */
export function nextAnnouncement(previous: string, turn: Turn | null, language: Language): string {
  const t = tutorMessages[language].announce;
  if (!turn) return previous === t.responding ? t.stopped : previous;
  if (turn.interrupted) return t.stopped;
  if (turn.error?.kind === "auth") return t.login;
  if (turn.error) return replyErrorMessage(turn.error, turnText(turn) !== "", language);
  return turn.running ? t.responding : t.ready;
}
