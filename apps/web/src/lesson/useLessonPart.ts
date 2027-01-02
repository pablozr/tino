import type { LessonRef } from "@tino/core";
import { currentProgress, openSteps, readProgress, stepsDone } from "./step-progress.ts";
import { useLesson } from "./useLesson.ts";

/** Em que parte da aula o aluno está neste navegador. `started` é falso antes da primeira resposta; `finished`, só falta o exercício. */
type LessonPart = { at: number; total: number; started: boolean; finished: boolean };

/**
 * `null` sem aula, em aula sem partes, já respondida ou ainda não carregada. Sem progresso guardado, a aula só é buscada
 * com `always`: quem não vai dizer a parte não precisa dela.
 */
export function useLessonPart(ref: LessonRef | null, always = false): LessonPart | null {
  const saved = ref ? readProgress(ref) : {};
  const lesson = useLesson(ref?.courseId ?? "", ref?.lessonId ?? "", ref !== null && (always || Object.keys(saved).length > 0)).data;
  const steps = lesson?.lesson.steps ?? [];
  if (!lesson || steps.length === 0 || lesson.exerciseResult !== null || lesson.completedAt !== null) return null;
  const progress = currentProgress(steps, saved);
  return { at: openSteps(steps, progress), total: steps.length, started: Object.keys(progress).length > 0, finished: stepsDone(steps, progress) };
}
