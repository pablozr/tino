import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** Todos os arquivos sob `dir`, com caminho relativo em "/", sha256 e conteúdo em texto. */
export async function snapshotDir(dir: string): Promise<Record<string, { sha: string; content: string }>> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const snapshot: Record<string, { sha: string; content: string }> = {};
  for (const entry of entries.filter((e) => e.isFile()).sort((a, b) => join(a.parentPath, a.name).localeCompare(join(b.parentPath, b.name)))) {
    const full = join(entry.parentPath, entry.name);
    const bytes = await readFile(full);
    const rel = full.slice(dir.length + 1).split("\\").join("/");
    snapshot[rel] = { sha: createHash("sha256").update(bytes).digest("hex"), content: bytes.toString("utf8") };
  }
  return snapshot;
}

export function diffSnapshots(before: Record<string, { sha: string }>, after: Record<string, { sha: string }>) {
  return {
    created: Object.keys(after).filter((path) => !(path in before)).sort(),
    modified: Object.keys(after).filter((path) => path in before && before[path]?.sha !== after[path]?.sha).sort(),
    deleted: Object.keys(before).filter((path) => !(path in after)).sort(),
  };
}
