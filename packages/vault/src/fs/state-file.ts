import type { ZodType } from "zod";
import { writeFileAtomic } from "./atomic-write.ts";
import type { IssueBook } from "./issue-book.ts";
import { NewerFileError, noteNewer, parseJsonText, parseRawJson, quarantine, serializeJson } from "./json-files.ts";
import { relativeToRoot } from "./paths.ts";
import { readText } from "./read-files.ts";
import { keepUnreadable } from "./set-aside.ts";

type StateFile<T> = {
  file: string;
  schema: ZodType<T>;
  empty: T;
  /** Quantos níveis da raiz do JSON até um registro: `cards.<cartão>` são 2, `lessons.<aula>.<passo>` são 3. */
  recordDepth?: number;
};

/**
 * Lê um arquivo de histórico. Registro que o schema recusa fica de fora e os outros valem; o arquivo continua no lugar,
 * para dar para consertar, e a cópia sai antes da gravação seguinte. Sem nada para aproveitar, vai inteiro para a quarentena.
 * O de uma versão mais nova do Tino não é mexido: vira aviso, e `writeState` o recusa.
 */
export async function readState<T>(root: string, book: IssueBook, { file, schema, empty, recordDepth = 2 }: StateFile<T>): Promise<T> {
  const rel = relativeToRoot(root, file);
  const text = await readText(root, file);
  if (text === null) return empty;
  const parsed = parseJsonText(text, schema);
  if (parsed.ok) {
    book.clear(rel);
    return parsed.value;
  }
  if (noteNewer(root, book, file, text, schema)) return empty;
  const rest = goodRecords(text, schema, recordDepth);
  if (rest === null || JSON.stringify(rest) === JSON.stringify(empty)) {
    await quarantine(root, book, file, text, `${rel} inválido: ${parsed.error.message}`);
    return empty;
  }
  book.set(rel, `Parte de ${rel} não pôde ser lida e ficou de fora; o resto continua valendo. ${parsed.error.message}`, file);
  return rest;
}

/** Grava o arquivo inteiro. Se o que está no disco tem algo que não se lê, guarda uma cópia antes de trocar; se é de uma versão mais nova do Tino, recusa. */
export async function writeState<T>(root: string, book: IssueBook, { file, schema }: Pick<StateFile<T>, "file" | "schema">, value: T): Promise<void> {
  const rel = relativeToRoot(root, file);
  const data = `${serializeJson(schema, value, rel, 2)}\n`;
  await writeFileAtomic(root, file, data, async () => {
    const current = await readText(root, file);
    if (current !== null && noteNewer(root, book, file, current, schema)) throw new NewerFileError(rel);
    await keepUnreadable(root, file, (text) => parseJsonText(text, schema));
  });
  book.clear(rel);
}

/** O conteúdo sem os registros que o schema recusa; `null` se o problema não está só em registros. */
function goodRecords<T>(text: string, schema: ZodType<T>, recordDepth: number): T | null {
  let raw: unknown;
  try {
    raw = parseRawJson(text);
  } catch {
    return null;
  }
  const first = schema.safeParse(raw);
  if (first.success) return first.data;
  const bad = first.error.issues.map(({ path }) => path.slice(0, recordDepth));
  // Problema na raiz, como a versão ou a coleção inteira: não há registro para tirar.
  if (bad.some((path) => path.length < 2)) return null;
  const rest = schema.safeParse(without(raw, bad));
  return rest.success ? rest.data : null;
}

function without(node: unknown, bad: PropertyKey[][]): unknown {
  if (bad.length === 0 || typeof node !== "object" || node === null) return node;
  const entries = Object.entries(node).flatMap(([key, child]) => {
    const here = bad.filter(([head]) => String(head) === key).map((path) => path.slice(1));
    return here.some((path) => path.length === 0) ? [] : [[key, without(child, here)] as const];
  });
  return Array.isArray(node) ? entries.map(([, child]) => child) : Object.fromEntries(entries);
}
