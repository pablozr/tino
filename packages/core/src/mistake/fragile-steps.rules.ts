import type { Assessment } from "../assessment/assessment.types.ts";
import { lessonRefKey } from "../lesson/lesson.rules.ts";
import type { Lesson } from "../lesson/lesson.types.ts";
import { currentProgress, isFragile } from "../lesson/step-answers.schema.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import { REVIEW_SCORE } from "../review/review.schema.ts";
import { addDays, toLocalDate } from "../shared/date.rules.ts";
import { RECURRING_MISTAKES } from "./mistake.rules.ts";
import type { FragileStep } from "./mistake.types.ts";

type LessonAnswers = { courseId: string; lesson: Lesson; stepAnswers: StepAnswersFile; assessments: readonly Assessment[] };

/**
 * Os passos em que o aluno errou a checagem e o segundo caso. `settled` diz se depois ele mostrou que entendeu: acertou sem
 * chutar, em outro dia, o exercício ou um cartão da mesma aula (o arquivo não diz de que passo cada cartão trata).
 * No mesmo dia não vale: a explicação acabou de ser lida.
 */
export function fragileSteps({ courseId, lesson, stepAnswers, assessments }: LessonAnswers): (FragileStep & { settled: boolean })[] {
  const key = lessonRefKey({ courseId, lessonId: lesson.id });
  const steps = lesson.steps ?? [];
  const current = currentProgress(steps, stepAnswers.lessons[key] ?? {});
  const rightDays = assessments
    .filter((a) => lessonRefKey(a.item) === key && a.status === "corrigida" && a.score !== null && a.score >= REVIEW_SCORE.right && a.answer.confidence !== "chute")
    .map((a) => toLocalDate(new Date(a.answeredAt)));
  return steps.flatMap((step) => {
    const answers = current[step.id];
    if (answers?.at.second === undefined || !isFragile(step, answers)) return [];
    const at = answers.at.second;
    return [{ courseId, lessonId: lesson.id, step, answers, at, settled: rightDays.some((day) => day > toLocalDate(new Date(at))) }];
  });
}

/** Os que ainda voltam, do mais recente para o mais antigo, na mesma janela dos erros abertos. */
export function openFragileSteps({ courseId, lessons, stepAnswers, assessments, now }: Omit<LessonAnswers, "lesson"> & { lessons: readonly Lesson[]; now: Date }): FragileStep[] {
  const since = addDays(toLocalDate(now), -RECURRING_MISTAKES.windowDays);
  return lessons
    .flatMap((lesson) => fragileSteps({ courseId, lesson, stepAnswers, assessments }))
    .filter(({ at, settled }) => !settled && toLocalDate(new Date(at)) >= since)
    .map(({ settled: _settled, ...step }) => step)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
