import type { LanguagePreference } from "@tino/core";
import { RECURRING_MISTAKES, addDays, courseIdSchema, toLocalDate } from "@tino/core";
import type { IndexPort, MistakesResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

export function mistakesRoutes(deps: { vault: VaultPort; index: IndexPort; now: () => Date; language?: LanguagePreference }): Router {
  const router = Router();
  router.get("/api/courses/:course/mistakes", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const mistakes = await deps.index.recurringMistakes({
      courseId,
      since: addDays(toLocalDate(deps.now()), -RECURRING_MISTAKES.windowDays),
      limit: RECURRING_MISTAKES.limit,
      minCount: RECURRING_MISTAKES.minCount,
    });
    const body: MistakesResponse = { mistakes };
    res.json(body);
  });
  return router;
}
