import { useQuery } from "@tanstack/react-query";
import { languagePreferenceSchema, languageSchema } from "@tino/core/api/language.schema.ts";
import { type ReactNode, useEffect, useState } from "react";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext, locales } from "./language.ts";

const storageKey = "tino-language";

// O último idioma visto evita abrir em português e trocar logo depois; também vale com o servidor parado.
function lastLanguage() {
  try {
    return languageSchema.catch("pt").parse(localStorage.getItem(storageKey));
  } catch {
    return "pt";
  }
}

/** O idioma salvo no servidor vale para todas as telas e para o `lang` da página. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [last] = useState(lastLanguage);
  const saved = useQuery({ queryKey: queryKeys.language, queryFn: () => getJson("/api/language", languagePreferenceSchema) });
  const language = saved.data?.language ?? last;

  useEffect(() => {
    document.documentElement.lang = locales[language];
    try {
      localStorage.setItem(storageKey, language);
    } catch {
      // sem armazenamento local, a próxima abertura começa em português até o servidor responder
    }
  }, [language]);

  return <LanguageContext value={language}>{children}</LanguageContext>;
}
