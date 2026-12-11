import { discoveryFileName, discoveryFrontmatterSchema, formatDiscoveryMarkdown, parseDiscoveryMarkdown } from "@tino/core";
import type { DiscoveryEntry, Result } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { readText } from "../fs/read-files.ts";
import { discoveryFile, relativeToRoot } from "../fs/paths.ts";

export function createDiscoveryRepo(root: string, book: IssueBook) {
  async function writeDiscovery(entry: DiscoveryEntry): Promise<string> {
    const valid = discoveryFrontmatterSchema.parse(entry);
    const base = discoveryFileName(valid);
    let name = base;
    for (let n = 2; (await readText(root, discoveryFile(root, name))) !== null; n++) name = `${base}-${n}`;
    const file = discoveryFile(root, name);
    await writeFileAtomic(root, file, formatDiscoveryMarkdown(valid));
    return relativeToRoot(root, file);
  }

  async function readDiscovery(path: string): Promise<Result<DiscoveryEntry>> {
    const name = /^descobertas\/(.+)\.md$/.exec(path)?.[1];
    if (name === undefined) return { ok: false, error: { message: `Caminho de descoberta inválido: "${path}".` } };
    const file = discoveryFile(root, name);
    const text = await readText(root, file);
    if (text === null) return { ok: false, error: { message: `Descoberta "${path}" não existe.` } };
    const parsed = parseDiscoveryMarkdown(text);
    if (parsed.ok) book.clear(path);
    else book.set(path, parsed.error.message);
    return parsed;
  }

  return { writeDiscovery, readDiscovery };
}
