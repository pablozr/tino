import { emptyProgress, progressSchema } from "@tino/core";
import type { Progress } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, quarantine, serializeJson } from "../fs/json-files.ts";
import { readText } from "../fs/read-files.ts";
import { progressFile, relativeToRoot } from "../fs/paths.ts";

export function createProgressRepo(root: string, book: IssueBook) {
  const file = progressFile(root);
  const rel = relativeToRoot(root, file);

  async function readProgress(): Promise<Progress> {
    const text = await readText(root, file);
    if (text === null) return emptyProgress();
    const parsed = parseJsonText(text, progressSchema);
    if (!parsed.ok) {
      await quarantine(root, book, file, text, `progresso.json inválido: ${parsed.error.message}`);
      return emptyProgress();
    }
    book.clear(rel);
    return parsed.value;
  }

  async function writeProgress(progress: Progress): Promise<void> {
    await writeFileAtomic(root, file, `${serializeJson(progressSchema, progress, "progresso.json", 2)}\n`);
    book.clear(rel);
  }

  return { readProgress, writeProgress };
}
