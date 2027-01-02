import { z } from "zod";
import type { Issue } from "@tino/core";

type Segment = string | number;
type PatchField = { key: string; path: string; segments: Segment[]; schema: z.ZodType; messages: string[] };

/** Só `a.b[0].c`, o formato de `issuesFromZod`. Outros caminhos (`sources.0`, `texto`) pedem mais do que trocar um campo. */
const FIELD_PATH = /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*|\[\d+\])*$/;

export const segmentsOf = (path: string): Segment[] => (path.match(/\w+/g) ?? []).map((part) => (/^\d/.test(part) ? Number(part) : part));

const unwrapOptional = (schema: unknown): unknown => (schema instanceof z.ZodOptional ? unwrapOptional(schema.unwrap()) : schema);

function schemaAt(root: z.ZodType, segments: Segment[]): z.ZodType | null {
  let current: unknown = root;
  for (const segment of segments) {
    if (typeof segment === "number") current = current instanceof z.ZodArray ? current.element : null;
    else current = current instanceof z.ZodObject && Object.hasOwn(current.shape, segment) ? current.shape[segment] : null;
    current = unwrapOptional(current);
  }
  return current instanceof z.ZodType ? current : null;
}

/** Troca o valor no lugar. O pai precisa existir; só a última chave de um objeto pode faltar. */
export function setAt(root: unknown, segments: Segment[], value: unknown): boolean {
  let parent = root;
  for (const [i, segment] of segments.entries()) {
    if (typeof parent !== "object" || parent === null || Array.isArray(parent) !== (typeof segment === "number")) return false;
    const last = i === segments.length - 1;
    if (!Object.hasOwn(parent, segment) && !(last && typeof segment === "string")) return false;
    if (last) Object.assign(parent, { [segment]: value });
    else parent = (parent as Record<Segment, unknown>)[segment];
  }
  return true;
}

/** Os campos a pedir de novo, ou null se algum problema não aponta para um campo que dê para trocar sozinho. */
export function patchFields(schema: z.ZodType, draft: unknown, issues: Issue[]): PatchField[] | null {
  const messages = new Map<string, string[]>();
  for (const { path, message } of issues) {
    if (path === undefined || !FIELD_PATH.test(path)) return null;
    messages.set(path, [...(messages.get(path) ?? []), message]);
  }
  const fields: PatchField[] = [];
  // Do mais curto ao mais longo: o campo que contém outro já traz o de dentro.
  for (const path of [...messages.keys()].toSorted((a, b) => a.length - b.length)) {
    const own = (messages.get(path) ?? []).map((message) => `${path}: ${message}`);
    const outer = fields.find((field) => path.startsWith(`${field.path}.`) || path.startsWith(`${field.path}[`));
    if (outer) {
      outer.messages.push(...own);
      continue;
    }
    const segments = segmentsOf(path);
    const at = schemaAt(schema, segments);
    if (!at || !setAt(structuredClone(draft), segments, null)) return null;
    // A API do modelo não aceita colchetes em nome de propriedade.
    fields.push({ key: `campo_${fields.length + 1}`, path, segments, schema: at, messages: own });
  }
  return fields.length > 0 ? fields : null;
}

export const patchSchema = (fields: PatchField[]) => z.strictObject(Object.fromEntries(fields.map(({ key, schema }) => [key, schema])));

/** Uma cópia do rascunho com os campos trocados; o resto fica igual. */
export function applyPatch(draft: unknown, fields: PatchField[], values: Record<string, unknown>): unknown {
  const patched = structuredClone(draft);
  for (const { key, segments } of fields) setAt(patched, segments, values[key]);
  return patched;
}
