import { buildBoard, toLocalDate } from "@tino/core";
import type { BoardResponse, VaultPort } from "@tino/core";
import { Router } from "express";

export function boardRoutes(deps: { vault: VaultPort; now: () => Date }): Router {
  const { vault, now } = deps;
  const router = Router();
  router.get("/api/board", async (_req, res) => {
    const [{ courses }, progress, today, assessments] = await Promise.all([vault.listCourses(), vault.readProgress(), vault.readToday(), vault.listAssessments()]);
    const body: BoardResponse = buildBoard({ courses, progress, today, assessments, todayDate: toLocalDate(now()) });
    res.json(body);
  });
  return router;
}
