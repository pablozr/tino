import type { LanguagePreference } from "@tino/core";
import { buildBoard, completedLessonIds, lastCourseActivity, lessonRefKey, nextPendingLesson, remainingItems, toLocalDate } from "@tino/core";
import type { OverviewResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { currentLanguage } from "../messages.ts";
import { answerable, openReviewLessons, readLessonCards } from "../usecases/read-lesson-cards.ts";

export function overviewRoutes(deps: {
  vault: VaultPort;
  tutor: TutorPort;
  now: () => Date;
  language?: LanguagePreference;
  restoreInterrupted?: () => boolean;
}): Router {
  const { vault, tutor, now } = deps;
  const router = Router();
  router.get("/api/overview", async (_req, res) => {
    const language = await currentLanguage(deps.language);
    const [profile, { courses }, progress, today, saved, studies] = await Promise.all([
      vault.readProfile(),
      vault.listCourses(),
      vault.readProgress(),
      vault.readToday(),
      vault.listSaved(),
      vault.readStudies(),
      // Só para que um rotina.json inválido entre em vault.issues().
      vault.readRoutine(),
    ]);
    const todayDate = toLocalDate(now());
    // A mesma sessão que a tela Agora mostra: a de hoje, sem cartão de aula que não existe mais.
    // Só relê aula que entrou na lista: a recusada pelo cofre derrubaria o menu inteiro.
    const listed = new Set(courses.flatMap((course) => course.lessons.map((lesson) => lessonRefKey({ courseId: course.id, lessonId: lesson.id }))));
    const session = today?.date === todayDate
      ? answerable(today, await readLessonCards(vault, openReviewLessons(today).filter((ref) => listed.has(lessonRefKey(ref)))))
      : null;
    const conversations = await Promise.all(courses.map((course) => vault.readCourseConversation(course.id)));
    const body: OverviewResponse = {
      profileExists: profile !== null,
      courses: courses.map((course, i) => {
        const next = nextPendingLesson(course, progress);
        const completed = completedLessonIds(course, progress);
        return {
          ...course,
          done: completed.length,
          completed,
          next: next ? { id: next.id, title: next.title } : null,
          archived: studies.archived.includes(course.id),
          lastActivityAt: lastCourseActivity(course.id, conversations[i]?.at(-1)?.at, progress),
        };
      }),
      todayRemaining: session ? remainingItems(session) : 0,
      // pending não depende de avaliações
      boardPending: buildBoard({ courses, progress, today, assessments: [], saved, todayDate, language }).pending,
      issues: vault.issues(),
      restoreInterrupted: deps.restoreInterrupted?.() ?? false,
      tutor: tutor.status(),
    };
    res.json(body);
  });
  return router;
}
