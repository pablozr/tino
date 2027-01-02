import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Language } from "@tino/core";

/** Caminhos relativos a src/agents, também usados pelos evals. */
export const PROMPT_FILES = {
  "author-course.system": "author/author-course.system.md",
  "author-course.user": "author/author-course.user.md",
  "author-lesson-sources.user": "author/author-lesson-sources.user.md",
  "author-lesson.system": "author/author-lesson.system.md",
  "author-lesson.user": "author/author-lesson.user.md",
  "author-map.system": "author/author-map.system.md",
  "author-map.user": "author/author-map.user.md",
  "discover-topics.system": "research/discover-topics.system.md",
  "discover-topics.user": "research/discover-topics.user.md",
  "follow-up.system": "grader/follow-up.system.md",
  "follow-up.user": "grader/follow-up.user.md",
  "grade-answers.system": "grader/grade-answers.system.md",
  "grade-answers.user": "grader/grade-answers.user.md",
  "interview.system": "tutor/interview.system.md",
  "research-direction.system": "research/research-direction.system.md",
  "research-direction.user": "research/research-direction.user.md",
  "session.system": "session/session.system.md",
  "session.user": "session/session.user.md",
  "source-signal.system": "author/source-signal.system.md",
  "source-signal.user": "author/source-signal.user.md",
  "structured-patch.user": "structured-patch.user.md",
  "structured-repair.user": "structured-repair.user.md",
  "tutor.system": "tutor/tutor.system.md",
} as const;

type Prompt = { name: string; text: string; version: string };

const versionOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 12);

/** Carrega o prompt pelo nome estável, com quebras de linha normalizadas. */
export function loadPrompt(name: keyof typeof PROMPT_FILES): Prompt {
  const text = readFileSync(new URL(PROMPT_FILES[name], import.meta.url), "utf8").replace(/\r\n/g, "\n").trimEnd();
  return { name, text, version: versionOf(text) };
}

const PT_TEXT = {
  idioma: "português do Brasil",
  idiomaCurto: "português",
  idiomaCurso: "no idioma do curso existente (identificado pelo título, meta e aulas)",
  rotuloIdioma: "em português",
  rotuloCurso: "em português com acentos",
  rotuloCursoAula: "no idioma do curso",
  rotuloMapa: "no idioma do curso",
  exemploRotulo: '{ option: 2, id: "reference-vs-copy", label: "confuses a reference with a copy" }',
  instrucaoAvaliador: "Escreva em português do Brasil.",
};

type LanguageKey = keyof typeof PT_TEXT;

const LANGUAGES: Record<Language, Record<LanguageKey, string>> = {
  pt: PT_TEXT,
  en: {
    idioma: "inglês",
    idiomaCurto: "inglês",
    idiomaCurso: "no idioma do curso existente (identificado pelo título, meta e aulas)",
    rotuloIdioma: "em inglês",
    rotuloCurso: "em inglês",
    rotuloCursoAula: "no idioma do curso",
    rotuloMapa: "no idioma do curso",
    exemploRotulo: '{ option: 2, id: "reference-vs-copy", label: "confuses a reference with a copy" }',
    instrucaoAvaliador: "Escreva em inglês. O aluno pode responder em português ou inglês; não desconte nota por causa do idioma.",
  },
};

/** Troca os trechos que fixam o idioma; com português, o texto fica igual ao de antes dos parâmetros. Outras chaves de template ficam para o `renderTemplate`. */
export function localizePromptText(text: string, language: Language): string {
  const vars = LANGUAGES[language];
  return text.replace(/\{\{(\w+)\}\}/g, (match, key: string) => (key in vars ? vars[key as LanguageKey] : match));
}

/** Prompt com o idioma escolhido já aplicado; a versão é a do texto enviado à IA. */
export function localizedPrompt(name: keyof typeof PROMPT_FILES, language: Language): Prompt {
  const prompt = loadPrompt(name);
  const text = localizePromptText(prompt.text, language);
  return { name: prompt.name, text, version: versionOf(text) };
}

/** Troca `{{chave}}`; lança se faltar ou sobrar chave, porque isso é erro de quem chama. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  const used = new Set<string>();
  const text = template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = vars[key];
    if (value === undefined) throw new Error(`Template sem valor para {{${key}}}.`);
    used.add(key);
    return value;
  });
  const extra = Object.keys(vars).filter((key) => !used.has(key));
  if (extra.length > 0) throw new Error(`Template não usa: ${extra.join(", ")}.`);
  return text;
}
