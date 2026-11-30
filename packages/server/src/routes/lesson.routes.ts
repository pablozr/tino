import { lessonRefSchema, revealRequestSchema, revealRubric, toPublicLesson } from "@tino/core";
import type { LessonResponse, RevealResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

export function lessonRoutes(deps: { vault: VaultPort }): Router {
  const { vault } = deps;
  const router = Router();

  router.get("/api/courses/:course/lessons/:lesson", async (req, res) => {
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson });
    const [lesson, course, progress] = await Promise.all([vault.readLesson(ref), vault.readCourse(ref.courseId), vault.readProgress()]);
    if (!lesson.ok) throw new HttpError(404, "not_found", lesson.error.message);
    const body: LessonResponse = {
      courseId: ref.courseId,
      courseTitle: course.ok ? course.value.title : ref.courseId,
      lesson: toPublicLesson(lesson.value),
      fileName: `${ref.lessonId}.md`,
      filePath: vault.lessonFilePath(ref),
      completedAt: progress.lessons[`${ref.courseId}/${ref.lessonId}`]?.completedAt ?? null,
    };
    res.json(body);
  });

  // A régua só sai aqui; a resposta do aluno é validada mas não é gravada.
  router.post("/api/courses/:course/lessons/:lesson/reveal", async (req, res) => {
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson });
    parseInput(revealRequestSchema, req.body ?? {});
    const lesson = await vault.readLesson(ref);
    if (!lesson.ok) throw new HttpError(404, "not_found", lesson.error.message);
    const body: RevealResponse = { rubric: revealRubric(lesson.value) };
    res.json(body);
  });

  return router;
}
