import { Router } from "express";
import type { RequestHandler } from "express";

export function eventsRoutes(deps: { sse: { handler: RequestHandler } }): Router {
  const router = Router();
  router.get("/api/events", deps.sse.handler);
  return router;
}
