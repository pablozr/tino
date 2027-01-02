import { basename } from "node:path";
import { issueFromZod } from "@tino/core";
import type { Result } from "@tino/core";
import type { ZodType } from "zod";
import { isBusy, renameWithRetry } from "./atomic-write.ts";
import { exclusive } from "./exclusive.ts";
import type { IssueBook } from "./issue-book.ts";
import { relativeToRoot } from "./paths.ts";
import { readText } from "./read-files.ts";
import { asidePath, keptNotice } from "./set-aside.ts";

// Alguns editores do Windows salvam com BOM, que o JSON.parse recusa.
export const parseRawJson = (text: string): unknown => JSON.parse(text.replace(/^\uFEFF/, ""));

export function parseJsonText<T>(text: string, schema: ZodType<T>): Result<T> {
  let raw: unknown;
  try {
    raw = parseRawJson(text);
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

/** Renomeia o arquivo inválido para <nome>.invalid-<ts>.json, sem apagar nada, e registra a issue. `text` é o que foi lido e recusado. */
export async function quarantine(root: string, book: IssueBook, file: string, text: string, reason: string): Promise<void> {
  await exclusive(async () => {
    // Outra leitura já o tirou do lugar, ou uma restauração pôs outro ali: o que está no disco não é o que foi recusado.
    if ((await readText(root, file)) !== text) return;
    const target = await asidePath(file);
    try {
      await renameWithRetry(root, file, target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      if (!isBusy(error)) throw error;
      // Preso por outro programa, ele fica onde está: a tela segue, e a gravação seguinte copia o arquivo antes de trocar.
      book.set(relativeToRoot(root, file), `${reason} O arquivo está em uso por outro programa e continua no lugar.`, file);
      return;
    }
    book.set(relativeToRoot(root, file), `${reason} ${keptNotice(basename(file), [basename(target)])}`, target);
  });
}
