import { existsSync } from "node:fs";
import type { VaultIssue } from "@tino/core";

/** Problemas conhecidos do vault, um por caminho (relativo à raiz); some quando o arquivo volta a ser válido. */
export function createIssueBook() {
  const byPath = new Map<string, Omit<VaultIssue, "path"> & { source?: string }>();
  return {
    /** Com `source` (caminho absoluto do arquivo ruim ou da cópia dele), o problema vale só enquanto ele existir. */
    set(path: string, message: string, source?: string): void {
      byPath.set(path, { message, source });
    },
    /** Arquivo de uma versão mais nova do Tino; o aviso vale enquanto ele existir. */
    setNewer(path: string, message: string, source: string): void {
      byPath.set(path, { message, source, newer: true });
    },
    clear(path: string): void {
      byPath.delete(path);
    },
    replaceUnder(prefix: string, issues: VaultIssue[]): void {
      for (const path of [...byPath.keys()]) if (path.startsWith(prefix)) byPath.delete(path);
      for (const issue of issues) byPath.set(issue.path, { message: issue.message });
    },
    list(): VaultIssue[] {
      for (const [path, { source }] of byPath) if (source !== undefined && !existsSync(source)) byPath.delete(path);
      return [...byPath].map(([path, { message, newer }]) => ({ path, message, ...(newer ? { newer } : {}) }));
    },
  };
}

export type IssueBook = ReturnType<typeof createIssueBook>;
