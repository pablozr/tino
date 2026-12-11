/**
 * Provedores de IA conhecidos (ADR 0027) e o estado simulado do login no Codex (cards 214 e 215).
 * Nada aqui fala com o servidor: a lista real vem da rota de provedores quando ela existir.
 */

/** Estados do login no Codex e o texto curto de cada um. Com a flag `enginePicker`, simulados. */
export const codexStatus = {
  desconectado: "Não conectado",
  conectando: "Conferindo o login…",
  conectado: "Conectado, pela sua assinatura do ChatGPT",
} as const;

type CodexState = keyof typeof codexStatus;

/** Tempo da conferência simulada (ms): só para os três estados aparecerem na tela. */
export const simulatedCheckMs = 1200;

/** Próximo estado ao pedir a conferência: só sai de "desconectado"; conferindo ou conectado, fica como está. */
export function startCodexCheck(state: CodexState): CodexState {
  return state === "desconectado" ? "conectando" : state;
}

/** O Claude é o provedor de hoje; o Codex ainda não chegou (sem a flag, aparece como "Em breve"). */
export const claudeStatus = "Conectado, pela sua assinatura";
export const codexSoon = "Em breve";
