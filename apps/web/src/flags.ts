/**
 * Flags do front, lidas na hora do build (variáveis VITE_ do Vite). Todas desligadas por padrão:
 * uma flag só liga com a variável igual a "1" no build, nunca por configuração do usuário.
 */
export const flags = {
  /**
   * Seletor de provedor na conversa e Configurações > Provedores, com o catálogo e o login do Codex e do Claude
   * vindos do servidor (cards 214 a 230). Liga com VITE_TINO_ENGINE_PICKER=1.
   */
  enginePicker: import.meta.env.VITE_TINO_ENGINE_PICKER === "1",
} as const;
