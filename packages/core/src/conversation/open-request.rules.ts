import { daysBetween } from "../shared/date.rules.ts";
import type { ConversationEntry } from "./conversation.types.ts";

/** Depois disso, o pedido é passado, não algo por retomar. */
const MAX_AGE_DAYS = 7;
const GREETING = /^(?:oi+|ol[áa]|e a[íi]|bom dia|boa tarde|boa noite|hi|hello|hey)[\s!.,?]*$/i;
const LAST_LINES = 3;

/** A interrogação no meio de um endereço não conta. */
const QUESTION = /\?["'”’)*_]*(?:\s|$)/;

/**
 * O orientador precisa de algo para atender: pergunta já na primeira metade e termina perguntando. Depois de uma
 * resposta completa, a pergunta do fim é só um convite a seguir.
 */
function asks(text: string): boolean {
  const lines = text.split("\n").filter((line) => line.trim());
  const first = lines.findIndex((line) => QUESTION.test(line));
  const length = (part: string[]) => part.join("\n").length;
  return first >= 0 && length(lines.slice(0, first)) < length(lines) / 2 && lines.slice(-LAST_LINES).some((line) => QUESTION.test(line));
}

/** Virou curso, aula ou guardado: o pedido chegou a algum lugar. */
const delivered = ({ actions }: ConversationEntry) => actions?.some(({ target }) => target === "course" || target === "lesson" || target === "saved") ?? false;

const waiting = (reply: ConversationEntry) => !delivered(reply) && (reply.error !== undefined || asks(reply.text));

/**
 * O pedido que a última conversa geral deixou no meio: o orientador não respondeu, ou perguntou algo e a pessoa parou
 * ali. Volta pelas perguntas dele até a mensagem que começou o assunto. `null` com a conversa resolvida ou antiga.
 */
export function openRequest({ date, entries }: { date: string; entries: ConversationEntry[] }, today: string): { date: string; text: string } | null {
  if (daysBetween(date, today) > MAX_AGE_DAYS) return null;
  let text: string | null = null;
  for (const entry of entries.toReversed()) {
    if (entry.role === "assistant") {
      if (!waiting(entry)) break;
    } else if (entry.text.trim() && !GREETING.test(entry.text.trim())) text = entry.text.trim();
  }
  return text === null ? null : { date, text };
}
