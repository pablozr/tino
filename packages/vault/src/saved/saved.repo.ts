import { savedFileName, savedItemSchema } from "@tino/core";
import type { SavedDraft, SavedItem } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, serializeJson } from "../fs/json-files.ts";
import { listEntries, readText } from "../fs/read-files.ts";
import { relativeToRoot, savedDir, savedFile } from "../fs/paths.ts";

export function createSavedRepo(root: string, book: IssueBook) {
  async function listSaved(): Promise<SavedItem[]> {
    const found: SavedItem[] = [];
    for (const entry of await listEntries(savedDir(root))) {
      const id = /^(.+)\.json$/.exec(entry.name)?.[1];
      if (!entry.isFile() || id === undefined) continue;
      const rel = `entrada/${entry.name}`;
      let file: string;
      try {
        file = savedFile(root, id);
      } catch {
        book.set(rel, "Nome de guardado inválido.");
        continue;
      }
      const text = await readText(file);
      if (text === null) continue;
      const parsed = parseJsonText(text, savedItemSchema);
      if (!parsed.ok) {
        book.set(rel, `Guardado inválido: ${parsed.error.message}`);
        continue;
      }
      if (parsed.value.id !== id) {
        book.set(rel, "Guardado inválido: o id não bate com o nome do arquivo.");
        continue;
      }
      book.clear(rel);
      found.push(parsed.value);
    }
    return found.sort((a, b) => (a.savedAt < b.savedAt ? -1 : a.savedAt > b.savedAt ? 1 : 0));
  }

  async function readSaved(id: string): Promise<SavedItem | null> {
    const file = savedFile(root, id);
    const text = await readText(file);
    if (text === null) return null;
    const rel = relativeToRoot(root, file);
    const parsed = parseJsonText(text, savedItemSchema);
    if (!parsed.ok) {
      book.set(rel, `Guardado inválido: ${parsed.error.message}`);
      return null;
    }
    if (parsed.value.id !== id) {
      book.set(rel, "Guardado inválido: o id não bate com o nome do arquivo.");
      return null;
    }
    book.clear(rel);
    return parsed.value;
  }

  async function addSaved(draft: SavedDraft): Promise<SavedItem> {
    const base = savedFileName(draft);
    let id = base;
    for (let n = 2; (await readText(savedFile(root, id))) !== null; n++) id = `${base}-${n}`;
    const item = { ...draft, id };
    await writeFileAtomic(savedFile(root, id), `${serializeJson(savedItemSchema, item, "guardado", 2)}\n`);
    return item;
  }

  async function writeSaved(item: SavedItem): Promise<void> {
    const file = savedFile(root, item.id);
    await writeFileAtomic(file, `${serializeJson(savedItemSchema, item, "guardado", 2)}\n`);
    book.clear(relativeToRoot(root, file));
  }

  return { listSaved, readSaved, addSaved, writeSaved };
}
