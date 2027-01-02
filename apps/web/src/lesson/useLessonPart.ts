import type { LessonRef } from "@tino/core";
import { mergeProgress, openSteps, readProgress, stepsDone } from "./step-progress.ts";
import { useLesson } from "./useLesson.ts";

/** Em que parte da aula o aluno está, somando o cofre e este navegador. `started` é falso antes da primeira resposta; `finished`, só falta o exercício. */
type LessonPart = { at: number; total: number; started: boolean; finished: boolean };

/** `null` sem aula, em aula sem partes, já respondida ou ainda não carregada. */
export function useLessonPart(ref: LessonRef | null): LessonPart | null {
  const lesson = useLesson(ref?.courseId ?? "", ref?.lessonId ?? "", ref !== null).data;
  const steps = lesson?.lesson.steps ?? [];
  if (!ref || !lesson || steps.length === 0 || lesson.exerciseResult !== null || lesson.completedAt !== null) return null;
  const { progress } = mergeProgress(steps, readProgress(ref), lesson.stepAnswers);
  return { at: openSteps(steps, progress), total: steps.length, started: Object.keys(progress).length > 0, finished: stepsDone(steps, progress) };
}
