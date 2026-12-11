import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** Caminhos relativos a src/agents, também usados pelos evals. */
export const PROMPT_FILES = {
  "author-course.system": "author/author-course.system.md",
  "author-course.user": "author/author-course.user.md",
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
  "session.system": "session/session.system.md",
  "session.user": "session/session.user.md",
  "structured-repair.user": "structured-repair.user.md",
  "tutor.system": "tutor/tutor.system.md",
} as const;

/** Carrega o prompt pelo nome estável, com quebras de linha normalizadas. */
export function loadPrompt(name: keyof typeof PROMPT_FILES): { name: string; text: string; version: string } {
  const text = readFileSync(new URL(PROMPT_FILES[name], import.meta.url), "utf8").replace(/\r\n/g, "\n").trimEnd();
  return { name, text, version: createHash("sha256").update(text).digest("hex").slice(0, 12) };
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
