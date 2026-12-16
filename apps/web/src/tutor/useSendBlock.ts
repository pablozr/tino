import type { SelectorEngineId } from "@tino/core";
import { useProviderLogin } from "../settings/providerLogin.ts";
import { providerName, resolveChoice, selectable, useModelChoice } from "./modelChoice.ts";

/**
 * Card 216, com o login real dos cards 223 (Codex) e 227 (Claude): com a flag `enginePicker`, a conversa avisa
 * quando o provedor escolhido não está pronto. "blocked": a CLI confirmou que não há login, o envio espera e o
 * rascunho fica. "unknown": não deu para confirmar o login; o aviso é neutro e o envio continua livre.
 * `other` é o outro provedor, oferecido como atalho só quando o seletor aceita a escolha (card 373: o Codex sem o
 * piloto é recusado, e o botão não faria nada) e ele não está sabidamente desconectado.
 */
export function useSendBlock(
  enabled: boolean,
): { provider: "Claude" | "Codex"; kind: "blocked" | "unknown"; other: SelectorEngineId | null } | null {
  const wish = useModelChoice();
  const logins = { claude: useProviderLogin("claude", enabled), codex: useProviderLogin("codex", enabled) };
  if (!enabled) return null;
  // Codex não instalado já cai no Claude no seletor.
  const chosen = resolveChoice(wish, logins.codex.engines).provider;
  const state = logins[chosen].state;
  if (state === "conferindo" || state === "conectado") return null;
  const otherId: SelectorEngineId = chosen === "codex" ? "claude" : "codex";
  const otherState = logins[otherId].state;
  const other = logins[otherId].engines?.find((engine) => engine.id === otherId);
  const usable = !!other && selectable(other) && otherState !== "desconectado" && otherState !== "naoInstalado";
  return {
    provider: providerName(chosen),
    kind: state === "desconectado" ? "blocked" : "unknown",
    other: usable ? otherId : null,
  };
}
