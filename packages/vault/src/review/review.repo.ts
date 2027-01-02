import { emptyReviewState, reviewStateSchema } from "@tino/core";
import type { ReviewState } from "@tino/core";
import type { IssueBook } from "../fs/issue-book.ts";
import { reviewFile } from "../fs/paths.ts";
import { readState, writeState } from "../fs/state-file.ts";

export function createReviewRepo(root: string, book: IssueBook) {
  const state = () => ({ file: reviewFile(root), schema: reviewStateSchema, empty: emptyReviewState() });
  return {
    readReviewState: (): Promise<ReviewState> => readState(root, book, state()),
    writeReviewState: (review: ReviewState): Promise<void> => writeState(root, book, state(), review),
  };
}
