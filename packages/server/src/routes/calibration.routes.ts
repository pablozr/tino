import type { LanguagePreference } from "@tino/core";
import { CALIBRATION, addDays, confidenceCalibration, courseIdSchema, delayedRecall, toLocalDate, writtenLessonConcepts } from "@tino/core";
import type { CalibrationResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { readOutlineLessons } from "../usecases/read-outline-lessons.ts";

export function calibrationRoutes(deps: { vault: VaultPort; now: () => Date; language?: LanguagePreference }): Router {
  const router = Router();
  router.get("/api/courses/:course/calibration", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const since = addDays(toLocalDate(deps.now()), -CALIBRATION.windowDays);
    const [lessons, assessments, reviewState] = await Promise.all([readOutlineLessons(deps.vault, course.value), deps.vault.listAssessments({ from: since }), deps.vault.readReviewState()]);
    const body: CalibrationResponse = {
      ...confidenceCalibration(assessments, writtenLessonConcepts(course.value, lessons), since),
      delayedRecall: delayedRecall(reviewState, courseId, since),
    };
    res.json(body);
  });
  return router;
}
