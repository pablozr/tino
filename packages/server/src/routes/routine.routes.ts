import type { LanguagePreference, RoutineResponse, VaultPort } from "@tino/core";
import { routineRequestSchema } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

export function routineRoutes(deps: { vault: VaultPort; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const { vault, serialize } = deps;
  const router = Router();
  router.get("/api/routine", async (_req, res) => {
    const body: RoutineResponse = await vault.readRoutine();
    res.json(body);
  });
  router.put("/api/routine", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { routine, revision } = parseInput(routineRequestSchema, req.body, t.invalidInput);
    const written = await serialize(() => vault.writeRoutine(routine, revision));
    if (!written.ok) throw new HttpError(409, "conflict", written.reason === "invalid" ? t.routineUnreadable : t.routineChanged);
    const body: RoutineResponse = { routine, revision: written.revision, issue: null };
    res.json(body);
  });
  return router;
}
