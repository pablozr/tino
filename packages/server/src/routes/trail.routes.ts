import type { LanguagePreference } from "@tino/core";
import { courseIdSchema } from "@tino/core";
import type { TrailResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import type { createRunningWork } from "../queue/running-work.ts";
import { buildConceptMap } from "../usecases/build-concept-map.ts";
import { buildTrailView } from "../usecases/trail-view.ts";

export function trailRoutes(deps: { vault: VaultPort; tutor: TutorPort; builds: ReturnType<typeof createRunningWork<true>>; serialize: <T>(task: () => Promise<T>) => Promise<T>; now: () => Date; language?: LanguagePreference }): Router {
  const { vault } = deps;
  const router = Router();
  // A última falha de cada curso, para quem saiu da tela encontrá-la ao voltar. Some ao tentar de novo.
  const failures = new Map<string, string>();

  router.get("/api/courses/:course/trail", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    // Antes de ler o plano: se a montagem acabar no meio, a tela pergunta de novo em vez de perder o aviso.
    const running = deps.builds.get(courseId) !== null;
    const trail = await buildTrailView(vault, courseId, deps.now());
    if (trail === null) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const error = failures.get(courseId);
    const build = running ? { state: "running" as const, error: null } : error === undefined ? undefined : { state: "failed" as const, error };
    const body: TrailResponse = { ...trail, ...(build && { build }) };
    res.json(body);
  });

  router.post("/api/courses/:course/trail/build", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const ran = await deps.builds.run(courseId, true, async (signal) => {
      failures.delete(courseId);
      try {
        await buildConceptMap(deps, courseId, signal);
      } catch (error) {
        // Cancelada pela pessoa: não é falha.
        if (signal.aborted) return;
        if (error instanceof HttpError) failures.set(courseId, error.message);
        throw error;
      }
    });
    if (!ran) throw new HttpError(409, "conflict", t.conceptMapBuilding);
    res.status(204).end();
  });

  router.post("/api/courses/:course/trail/build/stop", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    await deps.builds.stop(parseInput(courseIdSchema, req.params.course, t.invalidInput));
    res.status(204).end();
  });
  return router;
}
