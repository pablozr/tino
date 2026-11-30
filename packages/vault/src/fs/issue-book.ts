import type { VaultIssue } from "@tino/core";

/** Problemas conhecidos do vault, um por caminho (relativo à raiz); some quando o arquivo volta a ser válido. */
export function createIssueBook() {
  const byPath = new Map<string, string>();
  return {
    set(path: string, message: string): void {
      byPath.set(path, message);
    },
    clear(path: string): void {
      byPath.delete(path);
    },
    clearUnder(prefix: string): void {
      for (const path of [...byPath.keys()]) if (path.startsWith(prefix)) byPath.delete(path);
    },
    list(): VaultIssue[] {
      return [...byPath].map(([path, message]) => ({ path, message }));
    },
  };
}

export type IssueBook = ReturnType<typeof createIssueBook>;
