import { emptyProgress, progressSchema } from "@tino/core";
import type { Progress } from "@tino/core";
import type { IssueBook } from "../fs/issue-book.ts";
import { progressFile } from "../fs/paths.ts";
import { readState, writeState } from "../fs/state-file.ts";

export function createProgressRepo(root: string, book: IssueBook) {
  const state = () => ({ file: progressFile(root), schema: progressSchema, empty: emptyProgress() });
  return {
    readProgress: (): Promise<Progress> => readState(root, book, state()),
    writeProgress: (progress: Progress): Promise<void> => writeState(root, book, state(), progress),
  };
}
