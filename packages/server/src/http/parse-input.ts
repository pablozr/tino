import type { z } from "zod";
import { HttpError } from "./http-error.ts";

function pathText(path: PropertyKey[]): string {
  return path.map((part, i) => (typeof part === "number" ? `[${part}]` : i === 0 ? String(part) : `.${String(part)}`)).join("");
}

/** Valida params, query ou corpo com um esquema do `core`; a falha vira 400 com as issues. */
export function parseInput<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issues = result.error.issues.map((issue) => ({ path: pathText(issue.path), message: issue.message }));
  throw new HttpError(400, "invalid_input", "Entrada inválida.", issues);
}
