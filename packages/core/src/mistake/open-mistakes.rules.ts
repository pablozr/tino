import type { Assessment } from "../assessment/assessment.types.ts";
import { lessonCards } from "../lesson/lesson.rules.ts";
import type { Card, Lesson } from "../lesson/lesson.types.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import { addDays, toLocalDate } from "../shared/date.rules.ts";
import { RECURRING_MISTAKES, declaredMistakes } from "./mistake.rules.ts";
import type { OpenMistake } from "./mistake.types.ts";

/** Quantos erros abertos o autor da próxima aula recebe. */
export const OPEN_MISTAKES_LIMIT = 3;

type CourseAnswers = { courseId: string; lessons: readonly Lesson[]; assessments: readonly Assessment[]; now: Date };

function questionOf(lesson: Lesson | undefined, item: Assessment["item"]): Lesson["exercise"] | Card | undefined {
  return lesson && (item.target === "exercise" ? lesson.exercise : lessonCards(lesson).find((card) => card.id === item.cardId));
}

/**
 * Erros do curso ainda sem prova de que passaram, do mais repetido para o menos e, no empate, do mais recente.
 * O erro fecha quando, depois dele, o aluno acerta sem chutar a mesma pergunta ou outra cuja régua nomeia o mesmo erro.
 * Pergunta que já não existe na aula fica de fora: não há o que retomar dela.
 */
export function openMistakes({ courseId, lessons, assessments, now }: CourseAnswers): OpenMistake[] {
  const byLesson = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const since = addDays(toLocalDate(now), -RECURRING_MISTAKES.windowDays);
  const answers = assessments
    .filter((a) => a.item.courseId === courseId && a.status === "corrigida")
    .sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt));

  const open = new Map<string, OpenMistake & { questions: Set<string> }>();
  for (const { item, answer, answeredAt, score, mistake } of answers) {
    const lesson = byLesson.get(item.lessonId);
    const question = questionOf(lesson, item);
    if (lesson === undefined || question === undefined) continue;
    const key = item.target === "card" ? `${item.lessonId}#${item.cardId}` : item.lessonId;
    if (mistake) {
      const before = open.get(mistake.id);
      open.set(mistake.id, {
        id: mistake.id,
        label: mistake.label,
        count: (before?.count ?? 0) + 1,
        lastAt: answeredAt,
        lessonId: item.lessonId,
        source: item.target,
        question: question.prompt,
        option: answer.option === undefined ? null : (question.options?.[answer.option - 1] ?? null),
        text: answer.text.trim(),
        questions: new Set([...(before?.questions ?? []), key]),
      });
    } else if (score !== null && score >= REVIEW_SCORE.right && answer.confidence !== "chute") {
      for (const { id, questions } of open.values()) {
        if (questions.has(key) || question.rubric.misconceptions?.some((m) => m.id === id)) open.delete(id);
      }
    }
  }
  return [...open.values()]
    .filter((m) => toLocalDate(new Date(m.lastAt)) >= since)
    .sort((a, b) => b.count - a.count || Date.parse(b.lastAt) - Date.parse(a.lastAt))
    .map(({ questions: _questions, ...m }) => m);
}

/**
 * O erro de uma aula anterior que esta aula retoma: estava aberto quando o aluno começou a respondê-la e a régua dela o nomeia.
 * `lessons` vem na ordem do curso. As respostas da própria aula não mudam o resultado.
 */
export function resumedMistake({ lessonId, ...course }: CourseAnswers & { lessonId: string }): OpenMistake | null {
  const position = course.lessons.findIndex((lesson) => lesson.id === lessonId);
  const lesson = course.lessons[position];
  if (lesson === undefined) return null;
  const own = course.assessments.filter((a) => a.item.courseId === course.courseId && a.item.lessonId === lessonId);
  const startedAt = Math.min(course.now.getTime(), ...own.map((a) => Date.parse(a.answeredAt)));
  const declared = new Set(declaredMistakes([lesson]).map((m) => m.id));
  const earlier = new Set(course.lessons.slice(0, position).map((l) => l.id));
  const open = openMistakes({ ...course, assessments: course.assessments.filter((a) => a.item.lessonId !== lessonId && Date.parse(a.answeredAt) <= startedAt), now: new Date(startedAt) });
  return open.find((m) => declared.has(m.id) && earlier.has(m.lessonId)) ?? null;
}
