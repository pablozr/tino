import type { Card, Lesson, LessonMeta, LessonRef, PublicLesson, Rubric } from "./lesson.types.ts";

export function toPublicLesson(l: Lesson): PublicLesson {
  const { rubric: _rubric, ...exercise } = l.exercise;
  const { cards: _cards, ...rest } = l;
  return { ...rest, exercise };
}

export function lessonCards(l: Lesson): Card[] {
  if (l.cards) return l.cards;
  if (!l.check) return [];
  return [{ id: "check", kind: "texto", prompt: l.check.question, rubric: { criteria: [l.check.answer] } }];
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
