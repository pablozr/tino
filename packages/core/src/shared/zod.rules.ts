import type { z } from "zod";
import type { Issue } from "./result.types.ts";

/** Todos os problemas do zod, com caminho no formato a.b[0].c. */
export function issuesFromZod(error: z.ZodError): Issue[] {
  return error.issues.map((issue) => {
    const path = issue.path.reduce<string>((acc, part) => (typeof part === "number" ? `${acc}[${part}]` : acc ? `${acc}.${String(part)}` : String(part)), "");
    return path ? { path, message: issue.message } : { message: issue.message };
  });
}

export function issueFromZod(error: z.ZodError, prefix?: string): Issue {
  const first = error.issues[0];
  if (!first) return { message: "Dados inválidos." };
  const parts = [...(prefix ? [prefix] : []), ...first.path.map(String)];
  const path = parts.length > 0 ? parts.join(".") : undefined;
  return path === undefined
    ? { message: first.message }
    : { path, message: `Campo "${path}": ${first.message}` };
}
