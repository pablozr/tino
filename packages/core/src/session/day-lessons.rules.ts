import type { CourseSummary } from "../course/course.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { LessonMeta } from "../lesson/lesson.types.ts";
import type { Progress } from "../progress/progress.types.ts";

/** Aulas pendentes do curso, na ordem dele, enquanto a soma couber em `minutes`; a primeira entra mesmo sem caber. */
export function lessonsForDay(course: CourseSummary, progress: Progress, minutes: number): LessonMeta[] {
  const lessons: LessonMeta[] = [];
  let total = 0;
  for (const lesson of course.lessons) {
    if (progress.lessons[lessonRefKey({ courseId: course.id, lessonId: lesson.id })] !== undefined) continue;
    total += lesson.minutes;
    if (lessons.length > 0 && total > minutes) break;
    lessons.push(lesson);
  }
  return lessons;
}
