import { readdirSync, readFileSync } from "node:fs";
import { z } from "zod";

// Mesmo formato de `languagePreferenceSchema` em packages/core; a casca não importa pacotes do monorepo.
const languagePreferenceSchema = z.strictObject({ language: z.enum(["pt", "en"]) });

export function readSavedLanguage(file: string): "pt" | "en" | null {
  try {
    const parsed = languagePreferenceSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data.language : null;
  } catch {
    return null;
  }
}

function hasFiles(directory: string): boolean {
  try {
    return readdirSync(directory).length > 0;
  } catch (error) {
    // Pasta ausente é instalação nova; qualquer outra falha conta como cofre existente e mantém o português.
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
}

/**
 * Idioma da janela e da bandeja: o salvo vale sempre; sem arquivo, a regra da primeira abertura do servidor
 * (instalação nova segue o Windows, quem já tem estudos continua em português).
 */
export function resolveLanguage({ file, vaultDir, locale }: { file: string; vaultDir: string; locale: string }): "pt" | "en" {
  const saved = readSavedLanguage(file);
  if (saved) return saved;
  return hasFiles(vaultDir) || /^pt\b/i.test(locale) ? "pt" : "en";
}
