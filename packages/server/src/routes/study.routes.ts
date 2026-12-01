import { archiveCourseRequestSchema, courseIdSchema } from "@tino/core";
import type { VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

export function studyRoutes(deps: { vault: VaultPort; serialize: <T>(task: () => Promise<T>) => Promise<T> }): Router {
  const { vault, serialize } = deps;
  const router = Router();
  router.post("/api/courses/:course/archive", async (req, res) => {
    const courseId = parseInput(courseIdSchema, req.params.course);
    const { archived } = parseInput(archiveCourseRequestSchema, req.body);
    const course = await vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", course.error.message);
    await serialize(async () => {
      const studies = await vault.readStudies();
      const others = studies.archived.filter((id) => id !== courseId);
      await vault.writeStudies({ ...studies, archived: archived ? [...others, courseId] : others });
    });
    res.status(204).end();
  });
  return router;
}
