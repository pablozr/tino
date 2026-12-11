import { useCodexLogin } from "../settings/codexLogin.ts";
import { resolveChoice, useModelChoice } from "./modelChoice.ts";
import { useEngines } from "./useEngines.ts";

/**
 * Card 216: com a flag `enginePicker`, a conversa não envia com um provedor desconectado.
 * O rascunho fica; só o envio espera. Hoje só o Codex pode estar desconectado, pelo login simulado das
 * Configurações (card 215). Devolve o nome do provedor que impede o envio, ou null.
 */
export function useSendBlock(enabled: boolean): "Codex" | null {
  const wish = useModelChoice();
  const engines = useEngines(enabled);
  const codex = useCodexLogin();
  if (!enabled) return null;
  const choice = resolveChoice(wish, engines.data?.engines);
  return choice.provider === "codex" && codex !== "conectado" ? "Codex" : null;
}
