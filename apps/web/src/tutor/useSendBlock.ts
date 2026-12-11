import { useCodexLogin } from "../settings/codexLogin.ts";
import { resolveChoice, useModelChoice } from "./modelChoice.ts";

/**
 * Card 216, com o login real do card 223: com a flag `enginePicker`, a conversa avisa quando o provedor escolhido
 * não está pronto. "blocked": o Codex confirmou que não há login, o envio espera e o rascunho fica.
 * "unknown": não deu para confirmar o login; o aviso é neutro e o envio continua livre.
 * Hoje só o Codex tem login a conferir; o Claude real vem no card 227.
 */
export function useSendBlock(enabled: boolean): { provider: "Codex"; kind: "blocked" | "unknown" } | null {
  const wish = useModelChoice();
  const login = useCodexLogin(enabled);
  if (!enabled || login.state === "conferindo" || login.state === "conectado") return null;
  // Codex não instalado já cai no Claude no seletor.
  if (resolveChoice(wish, login.engines).provider !== "codex") return null;
  return { provider: "Codex", kind: login.state === "desconectado" ? "blocked" : "unknown" };
}
