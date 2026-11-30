import type { Issue } from "@tino/core";
import type { z } from "zod";

export type ToolErrorCode = "invalid_input" | "not_found" | "conflict" | "precondition_failed" | "limit_exceeded" | "upstream_failed" | "internal";

export type ToolOutcome = { ok: true; text: string } | { ok: false; code: ToolErrorCode; text: string };

export function toolOk(text: string): ToolOutcome {
  return { ok: true, text };
}

/** Formato lido pelo modelo: `ERROR <código>`, o que fazer, e uma linha por problema. */
export function toolError(code: ToolErrorCode, action: string, issues: Issue[] = []): ToolOutcome {
  const lines = issues.map((i) => (i.path ? `- ${i.path}: ${i.message}` : `- ${i.message}`));
  return { ok: false, code, text: [`ERROR ${code}`, action, ...lines].join("\n") };
}

/** Todos os problemas do zod, com caminho no formato a.b[0].c. */
export function zodIssues(error: z.ZodError): Issue[] {
  return error.issues.map((issue) => {
    const path = issue.path.reduce<string>((acc, part) => (typeof part === "number" ? `${acc}[${part}]` : acc ? `${acc}.${String(part)}` : String(part)), "");
    return path ? { path, message: issue.message } : { message: issue.message };
  });
}
