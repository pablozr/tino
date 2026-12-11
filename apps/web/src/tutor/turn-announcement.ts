import { turnText, type startTurn } from "./chat-stream.ts";

type Turn = ReturnType<typeof startTurn>;

const errorReasons = {
  limit: "o limite da assinatura foi atingido",
  auth: "não foi possível entrar com a assinatura",
  network: "sem conexão com o serviço",
  invalid: "a resposta veio em formato inválido",
  timeout: "a resposta demorou demais",
  unknown: "erro inesperado",
};

export const announcements = {
  responding: "O orientador está respondendo.",
  ready: "Resposta pronta.",
  stopped: "Resposta interrompida.",
};

/** Passos mostrados na conversa quando falta entrar no Claude Code. A região viva só avisa que eles existem. */
export const loginSteps = [
  "1. Abra o Terminal.",
  "2. Execute `claude auth login`.",
  "3. Entre no navegador com a conta da sua assinatura.",
  "4. Volte ao Tino e clique em **Tentar de novo**.",
  "",
  "Se o Terminal disser que `claude` não foi encontrado, instale o Claude Code antes e repita o passo 2.",
].join("\n");

/** O comando dos passos de login, para o botão de copiar. */
export const loginCommand = "claude auth login";

/** Na primeira conversa, antes de qualquer erro: o orientador depende do login feito fora do app. */
export const loginFirst =
  "O orientador usa o login do Claude Code. Se você ainda não entrou, abra o Terminal, execute `claude auth login`, entre com a conta da sua assinatura e volte aqui.";

const loginHint = "Falta entrar no Claude Code: os passos estão na conversa.";

export function replyErrorMessage(error: NonNullable<Turn["error"]>, partial: boolean): string {
  const message = partial ? "A resposta parou no meio" : "O orientador não respondeu";
  return `${message}: ${errorReasons[error.kind] ?? errorReasons.unknown}.`;
}

/**
 * O que a região de aviso diz para o leitor de tela: uma frase por mudança de estado do turno, nunca o texto que chega.
 * Sem turno, mantém a frase anterior (o turno some quando a conversa gravada chega); se ele sumiu ainda respondendo,
 * foi parado.
 */
export function nextAnnouncement(previous: string, turn: Turn | null): string {
  if (!turn) return previous === announcements.responding ? announcements.stopped : previous;
  if (turn.interrupted) return announcements.stopped;
  if (turn.error) {
    const message = replyErrorMessage(turn.error, turnText(turn) !== "");
    return turn.error.kind === "auth" ? `${message} ${loginHint}` : message;
  }
  return turn.running ? announcements.responding : announcements.ready;
}
