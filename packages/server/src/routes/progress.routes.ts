import type { LanguagePreference } from "@tino/core";
import { completeLessonRequestSchema } from "@tino/core";
import type { VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { completeLesson } from "../usecases/complete-lesson.ts";

export function progressRoutes(deps: { vault: VaultPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const router = Router();
  router.post("/api/progress/lessons", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(completeLessonRequestSchema, req.body, t.invalidInput);
    const lesson = await deps.vault.readLesson(ref);
    if (!lesson.ok) throw new HttpError(404, "not_found", t.lessonNotFound(`${ref.courseId}/${ref.lessonId}`));
    await deps.serialize(() => completeLesson(deps, ref));
    res.status(204).end();
  });
  return router;
}
