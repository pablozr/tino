import type { LanguagePreference } from "@tino/core";
import { archiveCourseRequestSchema, courseIdSchema, focusCourseRequestSchema } from "@tino/core";
import type { VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { focusCourse } from "../usecases/focus-course.ts";

export function studyRoutes(deps: { vault: VaultPort; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const { vault, serialize } = deps;
  const router = Router();
  router.post("/api/courses/:course/archive", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const { archived } = parseInput(archiveCourseRequestSchema, req.body, t.invalidInput);
    const course = await vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    await serialize(async () => {
      const studies = await vault.readStudies();
      const others = studies.archived.filter((id) => id !== courseId);
      await vault.writeStudies({ ...studies, archived: archived ? [...others, courseId] : others });
    });
    res.status(204).end();
  });
  router.put("/api/focus", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { courseId } = parseInput(focusCourseRequestSchema, req.body, t.invalidInput);
    await serialize(async () => {
      const [course, studies] = await Promise.all([vault.readCourse(courseId), vault.readStudies()]);
      if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
      if (studies.archived.includes(courseId)) throw new HttpError(409, "conflict", t.courseArchived);
      const focused = await focusCourse(vault, courseId);
      if (!focused.ok) throw new HttpError(409, "conflict", t.planUnreadable);
    });
    res.status(204).end();
  });
  return router;
}
