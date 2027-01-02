import type { Card, CardQuestion, Lesson, LessonMeta, LessonRef, PublicLesson, Rubric } from "./lesson.types.ts";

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

/** A pergunta do cartão na forma respondida; `undefined` se o caso novo já não existe na aula. */
export function cardQuestion(card: Card, variant: boolean | undefined): CardQuestion | undefined {
  return variant ? card.variant : card;
}

/** Se a pergunta mostrada é o caso novo do cartão; `null` quando não é nenhuma das duas formas, porque a aula mudou depois. */
export function isVariantQuestion(card: Card, shown: Pick<CardQuestion, "prompt" | "options">): boolean | null {
  const same = (q: CardQuestion) => JSON.stringify([q.prompt, q.options]) === JSON.stringify([shown.prompt, shown.options]);
  if (card.variant === undefined || same(card)) return false;
  return same(card.variant) ? true : null;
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
