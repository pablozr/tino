import type { z } from "zod";
import type { Issue } from "./result.types.ts";

export function issueFromZod(error: z.ZodError, prefix?: string): Issue {
  const first = error.issues[0];
  if (!first) return { message: "Dados inválidos." };
  const parts = [...(prefix ? [prefix] : []), ...first.path.map(String)];
  const path = parts.length > 0 ? parts.join(".") : undefined;
  return path === undefined
    ? { message: first.message }
    : { path, message: `Campo "${path}": ${first.message}` };
}
