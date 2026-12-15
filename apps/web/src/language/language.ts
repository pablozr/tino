import type { Language } from "@tino/core";
import { createContext, useContext } from "react";

/** Sem provedor vale o português, a fonte dos textos. */
export const LanguageContext = createContext<Language>("pt");

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

/** Textos da área no idioma atual: cada `messages.ts` exporta `{ pt, en }`, com `en: typeof pt`. */
export function useMessages<T>(messages: Record<Language, T>): T {
  return messages[useLanguage()];
}

/** Para datas e horas com `Intl` e para o `lang` da página. */
export const locales: Record<Language, string> = { pt: "pt-BR", en: "en-US" };
