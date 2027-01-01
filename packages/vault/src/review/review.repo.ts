import { emptyReviewState, reviewStateSchema } from "@tino/core";
import type { ReviewState } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, quarantine, serializeJson } from "../fs/json-files.ts";
import { readText } from "../fs/read-files.ts";
import { relativeToRoot, reviewFile } from "../fs/paths.ts";

export function createReviewRepo(root: string, book: IssueBook) {
  const file = reviewFile(root);
  const rel = relativeToRoot(root, file);

  async function readReviewState(): Promise<ReviewState> {
    const text = await readText(root, file);
    if (text === null) return emptyReviewState();
    const parsed = parseJsonText(text, reviewStateSchema);
    if (!parsed.ok) {
      await quarantine(root, book, file, text, `revisao.json inválido: ${parsed.error.message}`);
      return emptyReviewState();
    }
    book.clear(rel);
    return parsed.value;
  }

  async function writeReviewState(state: ReviewState): Promise<void> {
    await writeFileAtomic(root, file, `${serializeJson(reviewStateSchema, state, "revisao.json", 2)}\n`);
    book.clear(rel);
  }

  return { readReviewState, writeReviewState };
}
