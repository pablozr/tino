import { chooseDirectionRequestSchema, closeTrialRequestSchema, directionNameSchema, researchDirectionRequestSchema } from "@tino/core";
import type { LanguagePreference, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { abortOnClose } from "../http/abort-on-close.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { chooseDirection } from "../usecases/choose-direction.ts";
import { closeTrial } from "../usecases/close-trial.ts";
import { buildDirectionsView } from "../usecases/direction-view.ts";
import { researchDirection } from "../usecases/research-direction.ts";

export function directionRoutes(deps: { vault: VaultPort; tutor: TutorPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const router = Router();
  // Pesquisa e criação gastam a cota: clique duplo e duas abas não pagam duas vezes.
  let busy = false;
  const once = async (message: string, task: () => Promise<void>) => {
    if (busy) throw new HttpError(409, "conflict", message);
    busy = true;
    try {
      await task();
    } finally {
      busy = false;
    }
  };

  router.get("/api/directions", async (_req, res) => {
    res.json(await buildDirectionsView(deps.vault, deps.now));
  });

  router.post("/api/directions/research", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const input = parseInput(researchDirectionRequestSchema, req.body, t.invalidInput);
    await once(t.directionBusy, () => researchDirection(deps, input, abortOnClose(res)));
    res.status(204).end();
  });

  router.post("/api/directions/:name/choose", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const name = parseInput(directionNameSchema, req.params.name, t.invalidInput);
    const { directionId } = parseInput(chooseDirectionRequestSchema, req.body, t.invalidInput);
    await once(t.directionBusy, () => chooseDirection(deps, { name, directionId }, abortOnClose(res)));
    res.status(204).end();
  });

  router.post("/api/directions/:name/close-trial", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const name = parseInput(directionNameSchema, req.params.name, t.invalidInput);
    await closeTrial(deps, { name, ...parseInput(closeTrialRequestSchema, req.body, t.invalidInput) });
    res.status(204).end();
  });
  return router;
}
