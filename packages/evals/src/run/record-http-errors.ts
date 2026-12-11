import { homedir } from "node:os";
import type { QueryFn } from "@tino/agent";

const httpError = /^((?:API Error:\s*|HTTP\s+)?([45]\d{2}))\b(?=\s|:|-|$)/i;

function cleanHttpError(text: string, paths: string[]): string | null {
  const line = text.trim();
  const status = httpError.exec(line);
  if (!status?.[1]) return null;
  // Respostas de autenticação podem repetir credenciais no corpo.
  if (status[2] === "401" || status[2] === "403") return status[1];
  let clean = line.replace(/sk-ant-[\w-]+|\bBearer[ \t]+[\w.~+/=-]+/gi, "[redacted]");
  clean = clean.replace(/(["']?(?:x-api-key|api[_-]key|access[_-]token|authorization)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi, "$1[redacted]");
  for (const path of paths.filter(Boolean)) {
    for (const variant of new Set([path, path.replaceAll("\\", "/"), JSON.stringify(path).slice(1, -1)])) {
      clean = clean.replaceAll(variant, "<LOCAL>");
    }
  }
  return clean.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 2048);
}

/** Captura o erro antes de o agente reduzi-lo a um código genérico. Só roda nos evals. */
export function recordHttpErrors(queryFn: QueryFn, errors: Set<string>, workspaceRoot: string): QueryFn {
  return (args) => {
    const query = queryFn(args);
    async function* observe() {
      for await (const message of query) {
        const candidates = message.type === "result" && (message.is_error || message.subtype !== "success")
          ? ("errors" in message ? message.errors : [message.result])
          : message.type === "assistant" && message.error
            ? message.message.content.flatMap((block) => block.type === "text" ? [block.text] : [])
            : [];
        for (const candidate of candidates) {
          const clean = cleanHttpError(candidate, [workspaceRoot, homedir()]);
          if (clean !== null) errors.add(clean);
        }
        yield message;
      }
    }
    return { [Symbol.asyncIterator]: observe, interrupt: () => query.interrupt(), close: () => query.close() };
  };
}
