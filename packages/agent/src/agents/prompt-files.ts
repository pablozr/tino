import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** Lê `prompts/<name>.md`, com quebras de linha normalizadas; `version` muda quando o texto muda. */
export function loadPrompt(name: string): { name: string; text: string; version: string } {
  const text = readFileSync(new URL(`./${name}.md`, import.meta.url), "utf8").replace(/\r\n/g, "\n").trimEnd();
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
