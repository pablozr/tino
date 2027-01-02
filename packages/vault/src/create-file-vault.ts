import type { LessonRef, VaultPort } from "@tino/core";
import { createAssessmentRepo } from "./assessment/assessment.repo.ts";
import { createConversationRepo } from "./conversation/conversation.repo.ts";
import { createCourseRepo } from "./course/course.repo.ts";
import { createDirectionRepo } from "./direction/direction.repo.ts";
import { createDiscoveryRepo } from "./discovery/discovery.repo.ts";
import { createIssueBook } from "./fs/issue-book.ts";
import { lessonFile } from "./fs/paths.ts";
import { withSetAsideNotices } from "./fs/set-aside.ts";
import { resolveVaultRoot, vaultPathInfo } from "./fs/vault-path.ts";
import { createManifestReader } from "./manifest/manifest.ts";
import { createProfileRepo } from "./profile/profile.repo.ts";
import { createProgressRepo } from "./progress/progress.repo.ts";
import { createReviewRepo } from "./review/review.repo.ts";
import { createStudiesRepo } from "./course/studies.repo.ts";
import { createRoutineRepo } from "./routine/routine.repo.ts";
import { createStepAnswersRepo } from "./lesson/step-answers.repo.ts";
import { createSavedRepo } from "./saved/saved.repo.ts";
import { createSessionRepo } from "./session/session.repo.ts";
import { createWatcher } from "./watch/watcher.ts";

export function createFileVault(options: { root: string; log?: (message: string) => void }): VaultPort {
  const root = resolveVaultRoot(options.root);
  const log = options.log ?? console.warn;
  const book = createIssueBook();

  return {
    ...createSessionRepo(root, book, log),
    ...createCourseRepo(root, book, log),
    ...createProgressRepo(root, book),
    ...createStepAnswersRepo(root, book),
    ...createStudiesRepo(root, book),
    ...createRoutineRepo(root, book),
    ...createReviewRepo(root, book),
    ...createAssessmentRepo(root, book, log),
    ...createProfileRepo(root, book),
    ...createDiscoveryRepo(root, book),
    ...createDirectionRepo(root, book, log),
    ...createSavedRepo(root, book, log),
    ...createConversationRepo(root, book, log),
    ...createManifestReader(root, log),
    lessonFilePath: (ref: LessonRef) => {
      const file = lessonFile(root, ref.courseId, ref.lessonId);
      vaultPathInfo(root, file, "file");
      return file;
    },
    issues: () => withSetAsideNotices(root, book.list()),
    watch: (listener) => createWatcher(root, listener, log),
  };
}
