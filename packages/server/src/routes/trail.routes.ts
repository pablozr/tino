import { courseIdSchema } from "@tino/core";
import type { TrailResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { buildTrailView, readOutlineLessons } from "../usecases/trail-view.ts";

export function trailRoutes(deps: { vault: VaultPort; tutor: TutorPort; serialize: <T>(task: () => Promise<T>) => Promise<T> }): Router {
  const { vault, tutor, serialize } = deps;
  const router = Router();
  const building = new Set<string>();

  router.get("/api/courses/:course/trail", async (req, res) => {
    const courseId = parseInput(courseIdSchema, req.params.course);
    const trail = await buildTrailView(vault, courseId);
    if (trail === null) throw new HttpError(404, "not_found", `Curso não encontrado: ${courseId}`);
    const body: TrailResponse = trail;
    res.json(body);
  });

  router.post("/api/courses/:course/trail/build", async (req, res) => {
    const courseId = parseInput(courseIdSchema, req.params.course);
    if (building.has(courseId)) throw new HttpError(409, "conflict", "O mapa deste curso já está sendo montado.");
    building.add(courseId);
    try {
      const found = await vault.readCourse(courseId);
      if (!found.ok) throw new HttpError(404, "not_found", found.error.message);
      const course = found.value;
      if (course.outline.every((item) => item.concepts !== undefined)) throw new HttpError(409, "conflict", "O mapa deste curso já está montado.");
      const lessons = await readOutlineLessons(vault, course);
      const abort = new AbortController();
      res.on("close", () => {
        if (!res.writableFinished) abort.abort();
      });
      // O modelo leva minutos: fica fora da fila de escrita, que só cobre reler, conferir e gravar.
      const built = await tutor.buildConceptMap({ course, lessons, signal: abort.signal });
      if (!built.ok) throw new HttpError(502, "upstream_failed", built.error.message);
      await serialize(async () => {
        const latest = await vault.readCourse(courseId);
        if (!latest.ok) throw new HttpError(404, "not_found", latest.error.message);
        if (JSON.stringify(latest.value.outline) !== JSON.stringify(course.outline)) {
          throw new HttpError(409, "conflict", "O plano mudou enquanto o mapa era montado. Tente de novo.");
        }
        await vault.writeCourse({ ...latest.value, outline: built.value.outline });
      });
      res.status(204).end();
    } finally {
      building.delete(courseId);
    }
  });
  return router;
}
