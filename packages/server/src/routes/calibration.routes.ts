import { CALIBRATION, addDays, confidenceCalibration, courseIdSchema, toLocalDate, writtenLessonConcepts } from "@tino/core";
import type { CalibrationResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { readOutlineLessons } from "../usecases/read-outline-lessons.ts";

export function calibrationRoutes(deps: { vault: VaultPort; now: () => Date }): Router {
  const router = Router();
  router.get("/api/courses/:course/calibration", async (req, res) => {
    const courseId = parseInput(courseIdSchema, req.params.course);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", `Curso não encontrado: ${courseId}`);
    const since = addDays(toLocalDate(deps.now()), -CALIBRATION.windowDays);
    const [lessons, assessments] = await Promise.all([readOutlineLessons(deps.vault, course.value), deps.vault.listAssessments({ from: since })]);
    const body: CalibrationResponse = confidenceCalibration(assessments, writtenLessonConcepts(course.value, lessons), since);
    res.json(body);
  });
  return router;
}
