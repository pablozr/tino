/**
 * Flags do front, lidas na hora do build (variáveis VITE_ do Vite). Todas desligadas por padrão:
 * uma flag só liga com a variável igual a "1" no build, nunca por configuração do usuário.
 */
export const flags = {
  /** Card 214: seletor de motor com lista simulada, sem servidor. Liga com VITE_TINO_ENGINE_PICKER=1. */
  enginePicker: import.meta.env.VITE_TINO_ENGINE_PICKER === "1",
} as const;
