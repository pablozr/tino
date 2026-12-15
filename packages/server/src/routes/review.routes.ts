import type { LanguagePreference } from "@tino/core";
import { answerCardRequestSchema, lessonRefSchema } from "@tino/core";
import type { VaultPort } from "@tino/core";
import { Router } from "express";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { answerCard } from "../usecases/answer-card.ts";
import { reviewAssessments } from "../usecases/review-assessments.ts";

export function reviewRoutes(deps: { vault: VaultPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; gradePending: () => Promise<void>; log: (message: string) => void; language?: LanguagePreference }): Router {
  const router = Router();
  router.post("/api/reviews/answer", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const body = parseInput(answerCardRequestSchema, req.body ?? {}, t.invalidInput);
    res.json(await deps.serialize(() => answerCard(deps, body)));
  });
  router.get("/api/reviews/assessments", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.query.courseId, lessonId: req.query.lessonId }, t.invalidInput);
    res.json(await reviewAssessments(deps, ref));
  });
  return router;
}
