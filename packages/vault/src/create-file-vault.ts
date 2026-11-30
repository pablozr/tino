import { resolve } from "node:path";
import type { LessonRef, VaultPort } from "@study/core";
import { createConversationRepo } from "./conversation.repo.ts";
import { createCourseRepo } from "./course.repo.ts";
import { createIssueBook } from "./issue-book.ts";
import { lessonFile } from "./paths.ts";
import { createProfileRepo } from "./profile.repo.ts";
import { createProgressRepo } from "./progress.repo.ts";
import { createSessionRepo } from "./session.repo.ts";
import { createWatcher } from "./watcher.ts";

export function createFileVault(options: { root: string }): VaultPort {
  const root = resolve(options.root);
  const book = createIssueBook();

  return {
    ...createSessionRepo(root, book),
    ...createCourseRepo(root, book),
    ...createProgressRepo(root, book),
    ...createProfileRepo(root, book),
    ...createConversationRepo(root, book),
    lessonFilePath: (ref: LessonRef) => lessonFile(root, ref.courseId, ref.lessonId),
    issues: () => book.list(),
    watch: (listener) => createWatcher(root, listener),
  };
}
