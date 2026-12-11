import type { EnginesResponse } from "@tino/core";

/**
 * Provedores de IA conhecidos (ADR 0027) e o estado do login no Codex.
 * Com a flag `enginePicker`, o estado vem de GET /api/engines (card 223): instalação e `loginStatus`.
 */

/** Estados do Codex na tela e o texto curto de cada um. */
export const codexStatus = {
  conferindo: "Conferindo o login…",
  naoInstalado: "Não instalado",
  desconectado: "Não conectado",
  desconhecido: "Login não confirmado",
  conectado: "Conectado, pela sua assinatura do ChatGPT",
} as const;

type CodexState = keyof typeof codexStatus;
type Engine = EnginesResponse["engines"][number];

/**
 * Estado do Codex a partir do catálogo. Sem catálogo ainda, "conferindo". O servidor só confirma
 * conectado ou desconectado quando o próprio Codex CLI confirma; o resto vem como `unknown`, que aqui vira
 * "desconhecido": um estado neutro, que não bloqueia o envio.
 */
export function codexState(engines: readonly Engine[] | undefined): CodexState {
  if (!engines) return "conferindo";
  const codex = engines.find((engine) => engine.id === "codex");
  if (!codex || codex.id !== "codex") return "desconhecido";
  if (codex.status === "not_installed") return "naoInstalado";
  if (codex.loginStatus === "logged_in") return "conectado";
  return codex.loginStatus === "not_logged_in" ? "desconectado" : "desconhecido";
}

/** O que o leitor de tela ouve depois de conferir o login. */
export const codexCheckResult: Record<CodexState, string> = {
  conferindo: "Conferindo o login do Codex…",
  naoInstalado: "O Codex não está instalado neste computador.",
  desconectado: "O Codex ainda não está conectado.",
  desconhecido: "Não deu para confirmar o login do Codex.",
  conectado: "Codex conectado.",
};

/** O Claude é o provedor de hoje; sem a flag, o Codex aparece como "Em breve". */
export const claudeStatus = "Conectado, pela sua assinatura";
export const codexSoon = "Em breve";
