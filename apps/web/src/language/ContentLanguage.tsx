import type { Language } from "@tino/core";
import { createContext, type ReactNode, useContext } from "react";
import { detectContentLanguage } from "./content-language.ts";
import { locales } from "./language.ts";

// Card 397: dentro de uma aula, trilha ou revisão há muito texto curto ("Filas", "Sim") que sozinho não diz o idioma.
// A tela descobre o idioma do estudo uma vez, pelo texto inteiro, e os blocos de dentro usam esse idioma quando o próprio texto não decide.
const CourseLanguageContext = createContext<Language | undefined>(undefined);

export function CourseLanguage({ language, children }: { language: Language | undefined; children: ReactNode }) {
  return <CourseLanguageContext.Provider value={language}>{children}</CourseLanguageContext.Provider>;
}

/** `language(texto)` para o `Markdown` e `lang(texto)` para o atributo; texto com idioma próprio ganha do idioma do estudo. */
export function contentTags(course: Language | undefined) {
  const language = (text: string) => detectContentLanguage(text) ?? course;
  const lang = (text: string): string | undefined => {
    const found = language(text);
    return found && locales[found];
  };
  return { language, lang };
}

export function useContentTags() {
  return contentTags(useContext(CourseLanguageContext));
}
