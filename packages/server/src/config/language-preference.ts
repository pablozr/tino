import { readdir } from "node:fs/promises";
import { languagePreferenceSchema } from "@tino/core";
import type { Language } from "@tino/core";
import { localPreferenceStore } from "./local-preference.ts";

async function hasFiles(directory: string) {
  try {
    return (await readdir(directory)).length > 0;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/** Idioma das telas e das mensagens. Com `enabled` falso, vale sempre o português e nada é gravado. */
export function createLanguagePreference({ file, vaultDir, enabled }: { file: string; vaultDir: string; enabled: boolean }) {
  const store = localPreferenceStore({ file, vaultDir, schema: languagePreferenceSchema });
  return {
    enabled,
    async current(): Promise<Language> {
      return enabled ? ((await store.read())?.language ?? "pt") : "pt";
    },
    save: (language: Language) => store.write({ language }),
    /**
     * Grava o idioma na primeira abertura: quem já tem estudos continua em português; instalação nova segue o Windows.
     * Precisa rodar antes de o servidor criar a pasta do cofre. No app, o Electron repassa o idioma do Windows ao Intl.
     */
    async chooseInitial(systemLocale = Intl.DateTimeFormat().resolvedOptions().locale) {
      if (!enabled || (await store.read())) return;
      const portuguese = (await hasFiles(vaultDir)) || /^pt\b/i.test(systemLocale);
      await store.write({ language: portuguese ? "pt" : "en" });
    },
  };
}
