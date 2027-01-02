import { completedLessonIds, lastCourseActivity, lessonRefKey, nextPendingLesson, remainingItems, toLocalDate } from "@tino/core";
import type { OverviewResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { profileExists } from "../usecases/general-focus.ts";
import { answerable, openReviewLessons, readLessonCards } from "../usecases/read-lesson-cards.ts";

export function overviewRoutes(deps: {
  vault: VaultPort;
  tutor: TutorPort;
  now: () => Date;
  restoreInterrupted?: () => boolean;
}): Router {
  const { vault, tutor, now } = deps;
  const router = Router();
  router.get("/api/overview", async (_req, res) => {
    const [hasProfile, { courses }, progress, today, saved, studies, assessments] = await Promise.all([
      profileExists(vault),
      vault.listCourses(),
      vault.readProgress(),
      vault.readToday(),
      vault.listSaved(),
      vault.readStudies(),
      vault.listAssessments(),
      // Só para que os arquivos que esta tela não usa entrem em vault.issues() se estiverem ilegíveis.
      vault.readRoutine(),
      vault.readStepAnswers(),
      vault.readReviewState(),
      vault.listDirections(),
      vault.readPlan(),
    ]);
    const todayDate = toLocalDate(now());
    // A mesma sessão que a tela Agora mostra: a de hoje, sem cartão de aula que não existe mais nem estudo arquivado.
    // Só relê aula que entrou na lista: a recusada pelo cofre derrubaria o menu inteiro.
    const listed = new Set(courses.flatMap((course) => course.lessons.map((lesson) => lessonRefKey({ courseId: course.id, lessonId: lesson.id }))));
    const session = today?.date === todayDate
      ? answerable(today, await readLessonCards(vault, openReviewLessons(today).filter((ref) => listed.has(lessonRefKey(ref)))), studies.archived)
      : null;
    const conversations = await Promise.all(courses.map((course) => vault.readCourseConversation(course.id)));
    const body: OverviewResponse = {
      profileExists: hasProfile,
      courses: courses.map((course, i) => {
        const next = nextPendingLesson(course, progress);
        const completed = completedLessonIds(course, progress);
        return {
          ...course,
          done: completed.length,
          completed,
          next: next ? { id: next.id, title: next.title } : null,
          archived: studies.archived.includes(course.id),
          lastActivityAt: lastCourseActivity(course.id, conversations[i]?.at(-1)?.at, progress, assessments),
        };
      }),
      todayRemaining: session ? remainingItems(session) : 0,
      // Em Rumo só os guardados esperam decisão; as aulas ficam em Agora e em Estudo.
      boardPending: saved.filter((item) => item.status === "open").length,
      issues: vault.issues(),
      restoreInterrupted: deps.restoreInterrupted?.() ?? false,
      tutor: tutor.status(),
    };
    res.json(body);
  });
  return router;
}
