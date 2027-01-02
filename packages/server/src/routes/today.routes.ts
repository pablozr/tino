import type { LanguagePreference } from "@tino/core";
import { itemStatusRequestSchema, setItemStatus, todayQuerySchema } from "@tino/core";
import type { IndexPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { buildTodayView } from "../usecases/today-view.ts";

export function todayRoutes(deps: { vault: VaultPort; index: IndexPort; ensureToday: { ensure(): Promise<void> }; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference; answering: () => boolean }): Router {
  const { vault, ensureToday } = deps;
  const router = Router();

  router.get("/api/today", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { minutes } = parseInput(todayQuerySchema, { minutes: req.query.minutes }, t.invalidInput);
    res.json(await buildTodayView(deps, minutes));
  });

  router.post("/api/today/ensure", async (_req, res) => {
    await ensureToday.ensure();
    res.status(204).end();
  });

  router.post("/api/today/items/:id/status", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { status } = parseInput(itemStatusRequestSchema, req.body, t.invalidInput);
    await deps.serialize(async () => {
      const session = await vault.readToday();
      if (!session) throw new HttpError(404, "not_found", t.todaysSessionMissing);
      const next = setItemStatus(session, req.params.id, status);
      if (!next.ok) throw new HttpError(404, "not_found", t.sessionItemNotFound(req.params.id));
      await vault.writeToday(next.value);
    });
    res.status(204).end();
  });

  return router;
}
