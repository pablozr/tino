import type { LanguagePreference } from "@tino/core";
import { exerciseAssessment, followUpRequestSchema, lessonRefKey, lessonRefSchema, optionOrder, revealRubric, submitExerciseRequestSchema, toPublicLesson } from "@tino/core";
import type { GraderPort, LessonResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { answerFollowUp } from "../usecases/answer-follow-up.ts";
import { submitExercise } from "../usecases/submit-exercise.ts";

export function lessonRoutes(deps: { vault: VaultPort; grader: GraderPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const { vault } = deps;
  const router = Router();

  router.get("/api/courses/:course/lessons/:lesson", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    const [lesson, course, progress, assessments] = await Promise.all([vault.readLesson(ref), vault.readCourse(ref.courseId), vault.readProgress(), vault.listAssessments()]);
    if (!lesson.ok) throw new HttpError(404, "not_found", t.lessonNotFound(`${ref.courseId}/${ref.lessonId}`));
    const answered = exerciseAssessment(assessments, ref);
    const { exercise } = lesson.value;
    const body: LessonResponse = {
      courseId: ref.courseId,
      courseTitle: course.ok ? course.value.title : ref.courseId,
      lesson: toPublicLesson(lesson.value),
      fileName: `${ref.lessonId}.md`,
      filePath: vault.lessonFilePath(ref),
      completedAt: progress.lessons[lessonRefKey(ref)]?.completedAt ?? null,
      exerciseResult: answered === undefined ? null : { assessment: answered, rubric: revealRubric(lesson.value) },
      // Calculada aqui porque a régua pode citar a ordem, e a tela não pode vê-la antes da resposta.
      ...(exercise.options && { optionOrder: optionOrder({ ...exercise, options: exercise.options }, `${lessonRefKey(ref)}#exercise`) }),
    };
    res.json(body);
  });

  // A régua só sai aqui, junto da avaliação gravada; reenviar devolve a mesma avaliação.
  router.post("/api/courses/:course/lessons/:lesson/exercise", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    const body = parseInput(submitExerciseRequestSchema, req.body ?? {}, t.invalidInput);
    res.json(await submitExercise(deps, ref, body));
  });

  // Só a segunda resposta (ou o pulo) da pergunta sobre o raciocínio; a nota fica com a primeira tentativa.
  router.post("/api/courses/:course/lessons/:lesson/exercise/follow-up", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    const body = parseInput(followUpRequestSchema, req.body ?? {}, t.invalidInput);
    res.json(await answerFollowUp(deps, ref, body));
  });

  return router;
}
