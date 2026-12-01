import { buildBoard, lessonRefKey, nextPendingLesson, remainingItems, toLocalDate } from "@tino/core";
import type { OverviewResponse, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";

export function overviewRoutes(deps: { vault: VaultPort; tutor: TutorPort; now: () => Date }): Router {
  const { vault, tutor, now } = deps;
  const router = Router();
  router.get("/api/overview", async (_req, res) => {
    const [profile, { courses }, progress, today, saved] = await Promise.all([vault.readProfile(), vault.listCourses(), vault.readProgress(), vault.readToday(), vault.listSaved()]);
    const body: OverviewResponse = {
      profileExists: profile !== null,
      courses: courses.map((course) => {
        const next = nextPendingLesson(course, progress);
        const completed = course.lessons.map((l) => l.id).filter((lessonId) => progress.lessons[lessonRefKey({ courseId: course.id, lessonId })] !== undefined);
        return { ...course, done: completed.length, completed, next: next ? { id: next.id, title: next.title } : null };
      }),
      todayRemaining: today ? remainingItems(today) : 0,
      // pending não depende de avaliações
      boardPending: buildBoard({ courses, progress, today, assessments: [], saved, todayDate: toLocalDate(now()) }).pending,
      issues: vault.issues(),
      tutor: tutor.status(),
    };
    res.json(body);
  });
  return router;
}
