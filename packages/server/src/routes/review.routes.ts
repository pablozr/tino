import { answerCardRequestSchema, lessonRefSchema } from "@tino/core";
import type { ReviewAssessmentsResponse, ReviewItem, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { answerCard } from "../usecases/answer-card.ts";

export function reviewRoutes(deps: {
  vault: VaultPort;
  now: () => Date;
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
  gradePending: () => Promise<void>;
  log: (message: string) => void;
}): Router {
  const router = Router();
  router.post("/api/reviews/answer", async (req, res) => {
    const body = parseInput(answerCardRequestSchema, req.body ?? {});
    res.json(await deps.serialize(() => answerCard(deps, body)));
  });
  router.get("/api/reviews/assessments", async (req, res) => {
    const ref = parseInput(lessonRefSchema, { courseId: req.query.courseId, lessonId: req.query.lessonId });
    const session = await deps.vault.readToday();
    const item = session?.items.find((i): i is ReviewItem => i.kind === "review" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId);
    if (session === null || item === undefined) throw new HttpError(404, "not_found", "Esta revisão não está na sessão de hoje.");
    const day = await deps.vault.listAssessments({ from: session.date, to: session.date });
    const assessments = item.cards.flatMap((card) => {
      const last = day.findLast((a) => a.item.target === "card" && a.item.courseId === ref.courseId && a.item.lessonId === ref.lessonId && a.item.cardId === card.id);
      return last === undefined ? [] : [last];
    });
    const body: ReviewAssessmentsResponse = { assessments };
    res.json(body);
  });
  return router;
}
