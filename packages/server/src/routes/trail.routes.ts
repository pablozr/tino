import type { LanguagePreference } from "@tino/core";
import { courseIdSchema } from "@tino/core";
import type { TrailResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { buildConceptMap } from "../usecases/build-concept-map.ts";
import { buildTrailView } from "../usecases/trail-view.ts";

export function trailRoutes(deps: { vault: VaultPort; tutor: TutorPort; serialize: <T>(task: () => Promise<T>) => Promise<T>; now: () => Date; language?: LanguagePreference }): Router {
  const { vault } = deps;
  const router = Router();
  const building = new Set<string>();

  router.get("/api/courses/:course/trail", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const trail = await buildTrailView(vault, courseId, deps.now());
    if (trail === null) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const body: TrailResponse = trail;
    res.json(body);
  });

  router.post("/api/courses/:course/trail/build", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    if (building.has(courseId)) throw new HttpError(409, "conflict", t.conceptMapBuilding);
    building.add(courseId);
    try {
      const abort = new AbortController();
      res.on("close", () => {
        if (!res.writableFinished) abort.abort();
      });
      await buildConceptMap(deps, courseId, abort.signal);
      res.status(204).end();
    } finally {
      building.delete(courseId);
    }
  });
  return router;
}
