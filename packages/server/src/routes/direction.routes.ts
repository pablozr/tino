import { chooseDirectionRequestSchema, closeTrialRequestSchema, directionNameSchema, researchDirectionRequestSchema } from "@tino/core";
import type { DirectionTask, LanguagePreference, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import type { createRunningWork } from "../queue/running-work.ts";
import { chooseDirection } from "../usecases/choose-direction.ts";
import { closeTrial } from "../usecases/close-trial.ts";
import { buildDirectionsView } from "../usecases/direction-view.ts";
import type { createPreparations } from "../usecases/preparations.ts";
import { researchDirection } from "../usecases/research-direction.ts";

export function directionRoutes(deps: { vault: VaultPort; tutor: TutorPort; now: () => Date; runs: ReturnType<typeof createRunningWork<DirectionTask>>; preparations: ReturnType<typeof createPreparations>; serialize: <T>(task: () => Promise<T>) => Promise<T>; log: (err: unknown) => void; language?: LanguagePreference }): Router {
  const router = Router();
  // A última falha, para quem saiu da tela encontrá-la ao voltar. Some ao tentar de novo ou dispensar.
  let failure: { task: DirectionTask; error: string } | null = null;
  // Pesquisa e criação gastam a cota: clique duplo e duas abas não pagam duas vezes.
  const once = async (message: string, task: DirectionTask, work: (signal: AbortSignal) => Promise<void>) => {
    const ran = await deps.runs.run("", task, async (signal) => {
      failure = null;
      try {
        await work(signal);
      } catch (error) {
        if (!signal.aborted && error instanceof HttpError) failure = { task, error: error.message };
        throw error;
      }
    });
    if (!ran) throw new HttpError(409, "conflict", message);
  };

  router.get("/api/directions", async (_req, res) => {
    const task = deps.runs.get("");
    res.json(await buildDirectionsView(deps.vault, deps.now, task ? { task, error: null } : failure));
  });

  router.post("/api/directions/research", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const input = parseInput(researchDirectionRequestSchema, req.body, t.invalidInput);
    await once(t.directionBusy, { kind: "research", ...input }, (signal) => researchDirection(deps, input, signal));
    res.status(204).end();
  });

  router.post("/api/directions/:name/choose", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const name = parseInput(directionNameSchema, req.params.name, t.invalidInput);
    const { directionId } = parseInput(chooseDirectionRequestSchema, req.body, t.invalidInput);
    await once(t.directionBusy, { kind: "choose", name, directionId }, async (signal) => {
      const courseId = await chooseDirection(deps, { name, directionId }, signal);
      const course = (await deps.vault.listCourses(courseId)).courses[0];
      const first = course?.lessons.length === 0 ? course.planned[0] : undefined;
      // A aula 1 começa aqui, e não na tela, que pode ter recarregado. Começa antes da resposta, para quem perguntar já a ver.
      if (first && !signal.aborted) void deps.preparations.write({ courseId, lessonId: first.id }).catch(deps.log);
    });
    res.status(204).end();
  });

  router.post("/api/directions/stop", async (_req, res) => {
    await deps.runs.stop("");
    res.status(204).end();
  });

  // Separado de parar: dispensar a falha numa aba não interrompe a nova tentativa feita em outra.
  router.post("/api/directions/dismiss", async (_req, res) => {
    failure = null;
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
