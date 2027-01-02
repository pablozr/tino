import { courseEvidence, courseIdSchema, toLocalDate } from "@tino/core";
import type { EvidenceResponse, LanguagePreference, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { answerable, openReviewLessons, readLessonCards } from "../usecases/read-lesson-cards.ts";
import { readOutlineLessons } from "../usecases/read-outline-lessons.ts";

export function evidenceRoutes(deps: { vault: VaultPort; now: () => Date; language?: LanguagePreference }): Router {
  const router = Router();
  router.get("/api/courses/:course/evidence", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const [lessons, assessments, reviewState, progress, stepAnswers, stored] = await Promise.all([
      readOutlineLessons(deps.vault, course.value),
      deps.vault.listAssessments(),
      deps.vault.readReviewState(),
      deps.vault.readProgress(),
      deps.vault.readStepAnswers(),
      deps.vault.readToday(),
    ]);
    const now = deps.now();
    // A mesma sessão de que o Agora parte, para os dois apontarem a mesma aula.
    const session = stored?.date === toLocalDate(now) ? answerable(stored, await readLessonCards(deps.vault, openReviewLessons(stored))) : null;
    const body: EvidenceResponse = courseEvidence({ course: course.value, lessons, assessments, reviewState, session, progress, stepAnswers, now });
    res.json(body);
  });
  return router;
}
