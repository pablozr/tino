import { parse, stringify } from "yaml";
import type { Result } from "./result.types.ts";

const FRONTMATTER = /^﻿?---[ \t]*\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/;

export function splitFrontmatter(md: string): Result<{ data: unknown; body: string }> {
  const text = md.replace(/\r\n?/g, "\n");
  const match = FRONTMATTER.exec(text);
  if (!match) return { ok: false, error: { message: "O arquivo precisa começar com um bloco de metadados entre linhas ---." } };
  try {
    const data: unknown = parse(match[1] ?? "") ?? {};
    return { ok: true, value: { data, body: text.slice(match[0].length) } };
  } catch (e) {
    const detail = e instanceof Error ? e.message.split("\n")[0] : "erro desconhecido";
    return { ok: false, error: { message: `Metadados YAML inválidos: ${detail}` } };
  }
}

export function joinFrontmatter(data: unknown, body: string): string {
  return `---\n${stringify(data, { lineWidth: 0 })}---\n${body}`;
}
