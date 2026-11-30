import { completeLessonRequestSchema } from "@tino/core";
import type { VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { completeLesson } from "../usecases/complete-lesson.ts";

export function progressRoutes(deps: { vault: VaultPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T> }): Router {
  const router = Router();
  router.post("/api/progress/lessons", async (req, res) => {
    const ref = parseInput(completeLessonRequestSchema, req.body);
    const lesson = await deps.vault.readLesson(ref);
    if (!lesson.ok) throw new HttpError(404, "not_found", lesson.error.message);
    await deps.serialize(() => completeLesson(deps, ref));
    res.status(204).end();
  });
  return router;
}
