import type { LanguagePreference } from "@tino/core";
import { exerciseAssessment, followUpRequestSchema, lessonRefKey, lessonRefSchema, optionOrder, resumedMistake, revealRubric, stepOptionOrders, submitExerciseRequestSchema, toPublicLesson } from "@tino/core";
import type { GraderPort, LessonResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { abortOnClose } from "../http/abort-on-close.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { answerFollowUp } from "../usecases/answer-follow-up.ts";
import { prepareLesson } from "../usecases/prepare-lesson.ts";
import { readOutlineLessons } from "../usecases/read-outline-lessons.ts";
import { submitExercise } from "../usecases/submit-exercise.ts";

export function lessonRoutes(deps: { vault: VaultPort; tutor: TutorPort; grader: GraderPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const { vault } = deps;
  const router = Router();
  const preparing = new Set<string>();

  router.get("/api/courses/:course/lessons/:lesson", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    const [lesson, course, progress, assessments] = await Promise.all([vault.readLesson(ref), vault.readCourse(ref.courseId), vault.readProgress(), vault.listAssessments()]);
    if (!lesson.ok) throw new HttpError(404, "not_found", t.lessonNotFound(`${ref.courseId}/${ref.lessonId}`));
    const answered = exerciseAssessment(assessments, ref);
    const { exercise } = lesson.value;
    const lessons = course.ok ? [...(await readOutlineLessons(vault, course.value)).values()] : [];
    const resumed = resumedMistake({ ...ref, lessons, assessments, now: deps.now() });
    const body: LessonResponse = {
      courseId: ref.courseId,
      courseTitle: course.ok ? course.value.title : ref.courseId,
      lesson: toPublicLesson(lesson.value),
      fileName: `${ref.lessonId}.md`,
      filePath: vault.lessonFilePath(ref),
      completedAt: progress.lessons[lessonRefKey(ref)]?.completedAt ?? null,
      exerciseResult: answered === undefined ? null : { assessment: answered, rubric: revealRubric(lesson.value) },
      ...(lesson.value.steps && { stepOrders: stepOptionOrders(lesson.value.steps, lessonRefKey(ref)) }),
      // Calculada aqui porque a régua pode citar a ordem, e a tela não pode vê-la antes da resposta.
      ...(exercise.options && { optionOrder: optionOrder({ ...exercise, options: exercise.options }, `${lessonRefKey(ref)}#exercise`) }),
      ...(resumed && { resumes: { lessonId: resumed.lessonId, ...(answered && { label: resumed.label }) } }),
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

  // Uma por curso de cada vez: clique duplo e duas abas não pagam duas escritas.
  router.post("/api/courses/:course/lessons/:lesson/prepare", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    if (preparing.has(ref.courseId)) throw new HttpError(409, "conflict", t.lessonPreparing);
    preparing.add(ref.courseId);
    try {
      await prepareLesson(deps, ref, abortOnClose(res));
      res.status(204).end();
    } finally {
      preparing.delete(ref.courseId);
    }
  });

  return router;
}
