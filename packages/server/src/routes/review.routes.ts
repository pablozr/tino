import { answerCardRequestSchema } from "@tino/core";
import type { VaultPort } from "@tino/core";
import { Router } from "express";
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
  return router;
}
