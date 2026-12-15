import { issuesFromZod } from "@tino/core";
import type { z } from "zod";
import { HttpError } from "./http-error.ts";

/** Valida params, query ou corpo com um esquema do `core`; a falha vira 400 com as issues. */
export function parseInput<S extends z.ZodType>(schema: S, data: unknown, message = "Entrada inválida."): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issues = issuesFromZod(result.error).map((issue) => ({ path: issue.path ?? "", message: issue.message }));
  throw new HttpError(400, "invalid_input", message, issues);
}
