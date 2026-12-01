import { resolve } from "node:path";
import type { LessonRef, VaultPort } from "@tino/core";
import { createAssessmentRepo } from "./assessment/assessment.repo.ts";
import { createConversationRepo } from "./conversation/conversation.repo.ts";
import { createCourseRepo } from "./course/course.repo.ts";
import { createDiscoveryRepo } from "./discovery/discovery.repo.ts";
import { createIssueBook } from "./fs/issue-book.ts";
import { lessonFile } from "./fs/paths.ts";
import { createManifestReader } from "./manifest/manifest.ts";
import { createProfileRepo } from "./profile/profile.repo.ts";
import { createProgressRepo } from "./progress/progress.repo.ts";
import { createReviewRepo } from "./review/review.repo.ts";
import { createStudiesRepo } from "./course/studies.repo.ts";
import { createSavedRepo } from "./saved/saved.repo.ts";
import { createSessionRepo } from "./session/session.repo.ts";
import { createWatcher } from "./watch/watcher.ts";

export function createFileVault(options: { root: string }): VaultPort {
  const root = resolve(options.root);
  const book = createIssueBook();

  return {
    ...createSessionRepo(root, book),
    ...createCourseRepo(root, book),
    ...createProgressRepo(root, book),
    ...createStudiesRepo(root, book),
    ...createReviewRepo(root, book),
    ...createAssessmentRepo(root, book),
    ...createProfileRepo(root, book),
    ...createDiscoveryRepo(root, book),
    ...createSavedRepo(root, book),
    ...createConversationRepo(root, book),
    ...createManifestReader(root),
    lessonFilePath: (ref: LessonRef) => lessonFile(root, ref.courseId, ref.lessonId),
    issues: () => book.list(),
    watch: (listener) => createWatcher(root, listener),
  };
}
