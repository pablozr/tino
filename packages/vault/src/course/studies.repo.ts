import { studiesSchema } from "@tino/core";
import type { Studies } from "@tino/core";
import type { IssueBook } from "../fs/issue-book.ts";
import { studiesFile } from "../fs/paths.ts";
import { readState, writeState } from "../fs/state-file.ts";

export function createStudiesRepo(root: string, book: IssueBook) {
  const state = () => ({ file: studiesFile(root), schema: studiesSchema, empty: { version: 1, archived: [] } satisfies Studies });
  return {
    readStudies: (): Promise<Studies> => readState<Studies>(root, book, state()),
    writeStudies: (studies: Studies): Promise<void> => writeState(root, book, state(), studies),
  };
}
