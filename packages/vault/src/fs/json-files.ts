import { basename } from "node:path";
import { issueFromZod } from "@tino/core";
import type { Result } from "@tino/core";
import type { ZodType } from "zod";
import { renameWithRetry } from "./atomic-write.ts";
import type { IssueBook } from "./issue-book.ts";
import { relativeToRoot } from "./paths.ts";
import { asidePath, keptNotice } from "./set-aside.ts";

export function parseJsonText<T>(text: string, schema: ZodType<T>): Result<T> {
  let raw: unknown;
  try {
    // Alguns editores do Windows salvam com BOM, que o JSON.parse recusa.
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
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
  const target = await asidePath(file);
  try {
    await renameWithRetry(root, file, target);
  } catch (error) {
    // Outra leitura simultânea já tirou o arquivo inválido do lugar; ele continua guardado uma vez só.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  book.set(relativeToRoot(root, file), `${reason} ${keptNotice(basename(file), [basename(target)])}`, target);
}
