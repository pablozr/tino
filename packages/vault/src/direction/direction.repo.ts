import { directionFileName, directionFileSchema } from "@tino/core";
import type { DirectionFile, DirectionRecord } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { NewerFileError, noteNewer, parseJsonText, serializeJson } from "../fs/json-files.ts";
import { directionFile, directionsDir, isSetAside, relativeToRoot } from "../fs/paths.ts";
import { listEntries, readText } from "../fs/read-files.ts";
import { skipBlockedPath } from "../fs/vault-path.ts";

const toText = (file: DirectionFile) => `${serializeJson(directionFileSchema, file, "rumo", 2)}\n`;

class ChangedFile extends Error {}

export function createDirectionRepo(root: string, book: IssueBook, log: (message: string) => void = console.warn) {
  // Sem quarentena: o arquivo inválido fica no lugar, para ser corrigido à mão.
  async function read(name: string): Promise<{ file: DirectionFile; text: string } | "newer" | null> {
    const file = directionFile(root, name);
    const text = await readText(root, file);
    if (text === null) return null;
    const parsed = parseJsonText(text, directionFileSchema);
    if (!parsed.ok) {
      if (noteNewer(root, book, file, text, directionFileSchema)) return "newer";
      book.set(`rumos/${name}.json`, `Rumo inválido: ${parsed.error.message}`);
      return null;
    }
    return { file: parsed.value, text };
  }

  async function listDirections(): Promise<DirectionRecord[]> {
    const found: DirectionRecord[] = [];
    book.replaceUnder("rumos/", []);
    for (const entry of await listEntries(root, directionsDir(root), log)) {
      const name = /^(.+)\.json$/.exec(entry.name)?.[1];
      if ((!entry.isFile() && !entry.isSymbolicLink()) || name === undefined || isSetAside(entry.name)) continue;
      try {
        directionFile(root, name);
      } catch {
        book.set(`rumos/${entry.name}`, "Nome de rumo inválido.");
        continue;
      }
      const saved = await skipBlockedPath(() => read(name), log);
      if (saved && saved !== "newer") found.push({ ...saved.file, name });
    }
    return found.sort((a, b) => Date.parse(a.researchedAt) - Date.parse(b.researchedAt));
  }

  async function addDirection(file: DirectionFile): Promise<DirectionRecord> {
    const base = directionFileName(file);
    let name = base;
    for (let n = 2; (await readText(root, directionFile(root, name))) !== null; n++) name = `${base}-${n}`;
    await writeFileAtomic(root, directionFile(root, name), toText(file));
    return { ...file, name };
  }

  async function chooseDirection(name: string, chosen: DirectionFile["chosen"]): Promise<boolean> {
    const file = directionFile(root, name);
    const saved = await read(name);
    if (!saved) return false;
    if (saved === "newer") throw new NewerFileError(relativeToRoot(root, file));
    try {
      await writeFileAtomic(root, file, toText({ ...saved.file, chosen }), async () => {
        if ((await readText(root, file)) !== saved.text) throw new ChangedFile();
      });
    } catch (error) {
      if (error instanceof ChangedFile) return false;
      throw error;
    }
    return true;
  }

  return { listDirections, addDirection, chooseDirection };
}
