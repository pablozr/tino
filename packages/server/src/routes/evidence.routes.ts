import { courseEvidence, courseIdSchema } from "@tino/core";
import type { EvidenceResponse, LanguagePreference, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { readOutlineLessons } from "../usecases/read-outline-lessons.ts";

export function evidenceRoutes(deps: { vault: VaultPort; now: () => Date; language?: LanguagePreference }): Router {
  const router = Router();
  router.get("/api/courses/:course/evidence", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const [lessons, assessments, reviewState, progress] = await Promise.all([
      readOutlineLessons(deps.vault, course.value),
      deps.vault.listAssessments(),
      deps.vault.readReviewState(),
      deps.vault.readProgress(),
    ]);
    const body: EvidenceResponse = courseEvidence({ course: course.value, lessons, assessments, reviewState, progress, now: deps.now() });
    res.json(body);
  });
  return router;
}
