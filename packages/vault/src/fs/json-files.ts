import { access } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { issueFromZod } from "@tino/core";
import type { Result } from "@tino/core";
import type { ZodType } from "zod";
import { renameWithRetry } from "./atomic-write.ts";
import type { IssueBook } from "./issue-book.ts";
import { relativeToRoot } from "./paths.ts";

export function parseJsonText<T>(text: string, schema: ZodType<T>): Result<T> {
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
export function serializeJson<T>(schema: ZodType<T>, value: unknown, label: string, indent?: number): string {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(`${label} inválido: ${issueFromZod(parsed.error).message}`);
  return JSON.stringify(parsed.data, null, indent);
}

/** Renomeia o arquivo inválido para <nome>.invalid-<ts>.json, sem apagar nada, e registra a issue. */
export async function quarantine(root: string, book: IssueBook, file: string, reason: string): Promise<void> {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const base = basename(file, ".json");
  const dir = dirname(file);
  let target = join(dir, `${base}.invalid-${stamp}.json`);
  for (let n = 2; ; n++) {
    try {
      await access(target);
    } catch {
      break;
    }
    target = join(dir, `${base}.invalid-${stamp}-${n}.json`);
  }
  try {
    await renameWithRetry(root, file, target);
  } catch (error) {
    // Outra leitura simultânea já tirou o arquivo inválido do lugar; ele continua guardado uma vez só.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  book.set(relativeToRoot(root, file), `${reason} O arquivo foi guardado como ${basename(target)}.`);
}
