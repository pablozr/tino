import { emptyStepAnswers, stepAnswersFileSchema } from "@tino/core";
import type { StepAnswersFile } from "@tino/core";
import type { IssueBook } from "../fs/issue-book.ts";
import { stepAnswersFile } from "../fs/paths.ts";
import { readState, writeState } from "../fs/state-file.ts";

export function createStepAnswersRepo(root: string, book: IssueBook) {
  const state = () => ({ file: stepAnswersFile(root), schema: stepAnswersFileSchema, empty: emptyStepAnswers(), recordDepth: 3 });
  return {
    readStepAnswers: (): Promise<StepAnswersFile> => readState(root, book, state()),
    writeStepAnswers: (answers: StepAnswersFile): Promise<void> => writeState(root, book, state(), answers),
  };
}
