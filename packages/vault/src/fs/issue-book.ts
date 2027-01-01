import { existsSync } from "node:fs";
import type { VaultIssue } from "@tino/core";

/** Problemas conhecidos do vault, um por caminho (relativo à raiz); some quando o arquivo volta a ser válido. */
export function createIssueBook() {
  const byPath = new Map<string, { message: string; copy?: string }>();
  return {
    /** Com `copy` (caminho absoluto da cópia guardada), o problema vale só enquanto ela existir. */
    set(path: string, message: string, copy?: string): void {
      byPath.set(path, { message, copy });
    },
    clear(path: string): void {
      byPath.delete(path);
    },
    replaceUnder(prefix: string, issues: VaultIssue[]): void {
      for (const path of [...byPath.keys()]) if (path.startsWith(prefix)) byPath.delete(path);
      for (const issue of issues) byPath.set(issue.path, { message: issue.message });
    },
    list(): VaultIssue[] {
      for (const [path, { copy }] of byPath) if (copy !== undefined && !existsSync(copy)) byPath.delete(path);
      return [...byPath].map(([path, { message }]) => ({ path, message }));
    },
  };
}

export type IssueBook = ReturnType<typeof createIssueBook>;
