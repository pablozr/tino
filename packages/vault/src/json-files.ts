import { basename, dirname, join } from "node:path";
import { issueFromZod } from "@study/core";
import type { Result } from "@study/core";
import { renameWithRetry } from "./atomic-write.ts";
import type { createIssueBook } from "./issue-book.ts";
import { relativeToRoot } from "./paths.ts";

type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false; error: Parameters<typeof issueFromZod>[0] } };

export function parseJsonText<T>(text: string, schema: Schema<T>): Result<T> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: { message: "JSON malformado." } };
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: issueFromZod(parsed.error) };
}

/** Valida antes de gravar: o vault não escreve o que ele mesmo recusaria ler. */
export function serializeJson<T>(schema: Schema<T>, value: unknown, label: string, indent?: number): string {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(`${label} inválido: ${issueFromZod(parsed.error).message}`);
  return JSON.stringify(parsed.data, null, indent);
}

/** Renomeia o arquivo inválido para <nome>.invalid-<ts>.json, sem apagar nada, e registra a issue. */
export async function quarantine(root: string, book: ReturnType<typeof createIssueBook>, file: string, reason: string): Promise<void> {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = join(dirname(file), `${basename(file, ".json")}.invalid-${stamp}.json`);
  await renameWithRetry(file, target);
  book.set(relativeToRoot(root, file), `${reason} O arquivo foi guardado como ${basename(target)}.`);
}
