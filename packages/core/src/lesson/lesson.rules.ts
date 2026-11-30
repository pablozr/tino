import type { Lesson, LessonMeta, LessonRef, PublicLesson, Rubric } from "./lesson.types.ts";

export function toPublicLesson(l: Lesson): PublicLesson {
  const { rubric: _rubric, ...exercise } = l.exercise;
  return { ...l, exercise };
}

export function revealRubric(l: Lesson): Rubric {
  return l.exercise.rubric;
}

export function lessonMeta(l: Lesson): LessonMeta {
  return { id: l.id, title: l.title, summary: l.summary, minutes: l.minutes, hasCheck: l.check !== undefined };
}

export function lessonRefKey(ref: LessonRef): string {
  return `${ref.courseId}/${ref.lessonId}`;
}
