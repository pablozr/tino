import type { LanguagePreference } from "@tino/core";
import { buildBoard, completedLessonIds, lastCourseActivity, nextPendingLesson, remainingItems, toLocalDate } from "@tino/core";
import type { OverviewResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { currentLanguage } from "../messages.ts";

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
    ]);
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
      todayRemaining: today ? remainingItems(today) : 0,
      // pending não depende de avaliações
      boardPending: buildBoard({ courses, progress, today, assessments: [], saved, todayDate: toLocalDate(now()), language }).pending,
      issues: vault.issues(),
      restoreInterrupted: deps.restoreInterrupted?.() ?? false,
      tutor: tutor.status(),
    };
    res.json(body);
  });
  return router;
}
