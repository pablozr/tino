import { issuesFromZod } from "@tino/core";
import type { core, z } from "zod";
import { HttpError, TextTooLongError } from "./http-error.ts";

/** O limite estourado por um texto, também dentro de uma união; `null` se o problema é outro. */
function textLimit(issues: core.$ZodIssue[]): number | null {
  for (const issue of issues) {
    if (issue.code === "too_big" && issue.origin === "string") return Number(issue.maximum);
    const nested = issue.code === "invalid_union" ? textLimit(issue.errors.flat()) : null;
    if (nested !== null) return nested;
  }
  return null;
}

/** Valida params, query ou corpo com um esquema do `core`; a falha vira 400 com as issues. */
export function parseInput<S extends z.ZodType>(schema: S, data: unknown, message = "Entrada inválida."): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const limit = textLimit(result.error.issues);
  if (limit !== null) throw new TextTooLongError(limit);
  const issues = issuesFromZod(result.error).map((issue) => ({ path: issue.path ?? "", message: issue.message }));
  throw new HttpError(400, "invalid_input", message, issues);
}
