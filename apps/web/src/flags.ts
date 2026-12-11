/**
 * Flags do front, lidas na hora do build (variáveis VITE_ do Vite), nunca por configuração do usuário.
 */

/** Flag ligada por padrão: só desliga com a variável igual a "0" no build. */
export function onUnlessZero(value: string | undefined): boolean {
  return value !== "0";
}

export const flags = {
  /**
   * Seletor de provedor na conversa e Configurações > Provedores, com o catálogo e o login do Codex e do Claude
   * vindos do servidor (cards 214 a 230). Ligada por padrão desde o card 250; VITE_TINO_ENGINE_PICKER=0 no build
   * volta ao comportamento antigo.
   */
  enginePicker: onUnlessZero(import.meta.env.VITE_TINO_ENGINE_PICKER),
} as const;
