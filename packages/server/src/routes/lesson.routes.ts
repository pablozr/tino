import type { LanguagePreference } from "@tino/core";
import { answerStepRequestSchema, currentProgress, exerciseAssessment, fragileSteps, followUpRequestSchema, lessonRefKey, lessonRefSchema, optionOrder, resumedMistake, revealRubric, stepAnswersSchema, stepOptionOrders, submitExerciseRequestSchema, toPublicLesson } from "@tino/core";
import type { GraderPort, LessonRef, LessonResponse, PreparationResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import { answerFollowUp } from "../usecases/answer-follow-up.ts";
import { recordStepAnswer } from "../usecases/answer-step.ts";
import type { createPreparations } from "../usecases/preparations.ts";
import { readOutlineLessons } from "../usecases/read-outline-lessons.ts";
import { submitExercise } from "../usecases/submit-exercise.ts";

export function lessonRoutes(deps: { vault: VaultPort; tutor: TutorPort; grader: GraderPort; now: () => Date; preparations: ReturnType<typeof createPreparations>; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference }): Router {
  const { vault, preparations } = deps;
  const router = Router();
  const { failures } = preparations;

  router.get("/api/courses/:course/lessons/:lesson", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    const [lesson, course, progress, assessments, steps] = await Promise.all([vault.readLesson(ref), vault.readCourse(ref.courseId), vault.readProgress(), vault.listAssessments(), vault.readStepAnswers()]);
    if (!lesson.ok) throw new HttpError(404, "not_found", t.lessonNotFound(`${ref.courseId}/${ref.lessonId}`));
    const answered = exerciseAssessment(assessments, ref);
    const { exercise } = lesson.value;
    const stepAnswers = Object.entries(currentProgress(lesson.value.steps ?? [], steps.lessons[lessonRefKey(ref)] ?? {})).map(([id, stored]) => [id, stepAnswersSchema.parse(stored)] as const);
    const lessons = course.ok ? [...(await readOutlineLessons(vault, course.value)).values()] : [];
    const resumed = resumedMistake({ ...ref, lessons, assessments, now: deps.now() });
    const settled = fragileSteps({ courseId: ref.courseId, lesson: lesson.value, stepAnswers: steps, assessments }).filter((step) => step.settled).map(({ step }) => step.id);
    const body: LessonResponse = {
      courseId: ref.courseId,
      courseTitle: course.ok ? course.value.title : ref.courseId,
      lesson: toPublicLesson(lesson.value),
      fileName: `${ref.lessonId}.md`,
      filePath: vault.lessonFilePath(ref),
      completedAt: progress.lessons[lessonRefKey(ref)]?.completedAt ?? null,
      exerciseResult: answered === undefined ? null : { assessment: answered, rubric: revealRubric(lesson.value) },
      ...(lesson.value.steps && { stepOrders: stepOptionOrders(lesson.value.steps, lessonRefKey(ref)) }),
      ...(stepAnswers.length > 0 && { stepAnswers: Object.fromEntries(stepAnswers) }),
      ...(settled.length > 0 && { settledSteps: settled }),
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

  router.post("/api/courses/:course/lessons/:lesson/steps", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    const body = parseInput(answerStepRequestSchema, req.body ?? {}, t.invalidInput);
    res.json(await recordStepAnswer(deps, ref, body));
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
    const ran = await preparations.write(ref);
    if (!ran) throw new HttpError(409, "conflict", t.lessonPreparing);
    res.status(204).end();
  });

  // Com outra aula do curso em andamento, não mexe nela.
  router.post("/api/courses/:course/lessons/:lesson/prepare/stop", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    if (preparations.get(ref.courseId)?.lessonId === ref.lessonId) await preparations.stop(ref.courseId);
    res.status(204).end();
  });

  // Separado de parar: dispensar a falha numa aba não interrompe a nova tentativa feita em outra.
  router.post("/api/courses/:course/lessons/:lesson/prepare/dismiss", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const ref = parseInput(lessonRefSchema, { courseId: req.params.course, lessonId: req.params.lesson }, t.invalidInput);
    if (failures.get(ref.courseId)?.ref.lessonId === ref.lessonId) failures.delete(ref.courseId);
    res.status(204).end();
  });

  router.get("/api/preparation", async (_req, res) => {
    const writing = preparations.list()[0];
    const failure = [...failures.values()].at(-1);
    const lessonRef = writing ?? failure?.ref;
    const course = lessonRef && (await vault.listCourses(lessonRef.courseId)).courses[0];
    // Fora do plano, a aula já está pronta.
    const planned = course?.planned.find((item) => item.id === lessonRef?.lessonId);
    const body: PreparationResponse = {
      preparation: lessonRef && course && planned
        ? { lessonRef, title: planned.title, courseTitle: course.title, state: writing ? "writing" : "failed", researching: writing !== undefined && preparations.isResearching(writing.courseId), error: writing ? null : (failure?.error ?? null) }
        : null,
    };
    res.json(body);
  });

  return router;
}
