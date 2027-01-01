import { studiesSchema } from "@tino/core";
import type { Studies } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, quarantine, serializeJson } from "../fs/json-files.ts";
import { readText } from "../fs/read-files.ts";
import { relativeToRoot, studiesFile } from "../fs/paths.ts";

export function createStudiesRepo(root: string, book: IssueBook) {
  const file = studiesFile(root);
  const rel = relativeToRoot(root, file);

  async function readStudies(): Promise<Studies> {
    const text = await readText(root, file);
    if (text === null) return { version: 1, archived: [] };
    const parsed = parseJsonText(text, studiesSchema);
    if (!parsed.ok) {
      await quarantine(root, book, file, text, `estudos.json inválido: ${parsed.error.message}`);
      return { version: 1, archived: [] };
    }
    book.clear(rel);
    return parsed.value;
  }

  async function writeStudies(studies: Studies): Promise<void> {
    await writeFileAtomic(root, file, `${serializeJson(studiesSchema, studies, "estudos.json", 2)}\n`);
    book.clear(rel);
  }

  return { readStudies, writeStudies };
}
