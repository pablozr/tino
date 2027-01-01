import type { LanguagePreference, Routine, RoutineResponse, VaultPort } from "@tino/core";
import { closeWeek, closeWeekRequestSchema, routineRequestSchema, stampRoutine, toLocalDate } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

export function routineRoutes(deps: { vault: VaultPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const { vault, serialize } = deps;
  const router = Router();

  /** Muda a rotina lida agora e só grava se ela ainda for a `revision` que o pedido viu. */
  async function write(revision: string | null, change: (current: Routine, today: string) => Routine): Promise<RoutineResponse> {
    return serialize(async () => {
      const routine = change((await vault.readRoutine()).routine, toLocalDate(deps.now()));
      const written = await vault.writeRoutine(routine, revision);
      if (written.ok) return { routine, revision: written.revision, issue: null };
      const t = await serverMessagesFor(deps.language);
      throw new HttpError(409, "conflict", written.reason === "invalid" ? t.routineUnreadable : t.routineChanged);
    });
  }

  router.get("/api/routine", async (_req, res) => {
    const body: RoutineResponse = await vault.readRoutine();
    res.json(body);
  });
  router.put("/api/routine", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { routine, revision } = parseInput(routineRequestSchema, req.body, t.invalidInput);
    res.json(await write(revision, (current, today) => stampRoutine(current, routine, today)));
  });
  router.post("/api/routine/close-week", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { week, revision, change } = parseInput(closeWeekRequestSchema, req.body, t.invalidInput);
    res.json(await write(revision, (current, today) => closeWeek(current, week, change, today)));
  });
  return router;
}
