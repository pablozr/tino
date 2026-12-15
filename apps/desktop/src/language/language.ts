import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

// Mesmo formato de `languagePreferenceSchema` em packages/core; a casca não importa pacotes do monorepo.
const languagePreferenceSchema = z.strictObject({ language: z.enum(["pt", "en"]) });

/** O mesmo `language.json` que o servidor lê: pasta de preferência local, fora do cofre. */
export function preferenceLanguageFile(serverArgs: string[], env: Record<string, string | undefined>, cwd = process.cwd()): string {
  const { values } = parseArgs({
    args: serverArgs,
    options: { "engine-preference-dir": { type: "string" } },
    strict: false,
  });
  const flag = values["engine-preference-dir"];
  const preferenceDir = typeof flag === "string"
    ? flag
    : env.TINO_ENGINE_PREFERENCE_DIR ?? join(env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Tino");
  return resolve(cwd, preferenceDir, "language.json");
}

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
