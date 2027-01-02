import { emptyStepAnswers, stepAnswersFileSchema } from "@tino/core";
import type { StepAnswersFile } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, quarantine, serializeJson } from "../fs/json-files.ts";
import { readText } from "../fs/read-files.ts";
import { relativeToRoot, stepAnswersFile } from "../fs/paths.ts";

export function createStepAnswersRepo(root: string, book: IssueBook) {
  const file = stepAnswersFile(root);
  const rel = relativeToRoot(root, file);

  async function readStepAnswers(): Promise<StepAnswersFile> {
    const text = await readText(root, file);
    if (text === null) return emptyStepAnswers();
    const parsed = parseJsonText(text, stepAnswersFileSchema);
    if (!parsed.ok) {
      await quarantine(root, book, file, text, `passos.json inválido: ${parsed.error.message}`);
      return emptyStepAnswers();
    }
    book.clear(rel);
    return parsed.value;
  }

  async function writeStepAnswers(answers: StepAnswersFile): Promise<void> {
    await writeFileAtomic(root, file, `${serializeJson(stepAnswersFileSchema, answers, "passos.json", 2)}\n`);
    book.clear(rel);
  }

  return { readStepAnswers, writeStepAnswers };
}
