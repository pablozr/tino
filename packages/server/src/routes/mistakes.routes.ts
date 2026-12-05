import { addDays, courseIdSchema, toLocalDate } from "@tino/core";
import type { IndexPort, MistakesResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

const WINDOW_DAYS = 60;
const MAX_MISTAKES = 5;
const MIN_COUNT = 2;

export function mistakesRoutes(deps: { vault: VaultPort; index: IndexPort; now: () => Date }): Router {
  const router = Router();
  router.get("/api/courses/:course/mistakes", async (req, res) => {
    const courseId = parseInput(courseIdSchema, req.params.course);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", `Curso não encontrado: ${courseId}`);
    const mistakes = await deps.index.recurringMistakes({
      courseId,
      since: addDays(toLocalDate(deps.now()), -WINDOW_DAYS),
      limit: MAX_MISTAKES,
      minCount: MIN_COUNT,
    });
    const body: MistakesResponse = { mistakes };
    res.json(body);
  });
  return router;
}
