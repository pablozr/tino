import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";

export const themePreferenceSchema = z.enum(["dark", "light", "auto"]);
type ThemePreference = z.infer<typeof themePreferenceSchema>;

const storedTheme = z.object({ theme: themePreferenceSchema });

/**
 * O tema escolhido no Tino, em um arquivo próprio no `userData`. Quem manda é a página do app; esta cópia só existe
 * para a janela abrir na cor certa antes de a página carregar.
 */
export function createThemePreference(file: string) {
  return {
    read: (): ThemePreference => {
      try {
        return storedTheme.parse(JSON.parse(readFileSync(file, "utf8"))).theme;
      } catch {
        // Sem arquivo ou ilegível: o padrão do Tino.
        return "dark";
      }
    },
    save: (theme: ThemePreference) => writeFileSync(file, JSON.stringify({ theme })),
  };
}
