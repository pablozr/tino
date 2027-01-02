import { currentProgress, isFragile, isRight, lessonRefKey, stepPhase } from "@tino/core";
import type { Lesson, LessonRef, LessonStep, StepAnswers, StepAnswersFile, VaultPort } from "@tino/core";

/** read_study_state mostra só os passos mais recentes; o resto fica em read_lesson. */
const RECENT_STEPS = 6;

const marked = (options: { text: string }[], picked: number | undefined) => JSON.stringify(options[(picked ?? 0) - 1]?.text ?? "");

/** As respostas aos passos da aula que ainda valem para o que ela pergunta agora. */
export function lessonStepAnswers(file: StepAnswersFile, ref: LessonRef, steps: LessonStep[]): Record<string, StepAnswers> {
  return currentProgress(steps, file.lessons[lessonRefKey(ref)] ?? {});
}

/** O que aconteceu no passo, como fato e sem nota. O palpite vem à parte, sem certo ou errado: é tentativa antes da explicação. */
export function describeStep(step: LessonStep, answers: StepAnswers = {}): string {
  const { prediction, check, second } = answers;
  const guess = step.prediction && typeof prediction === "number" ? `; palpite ${marked(step.prediction.options, prediction)}` : "";
  if (check === undefined) return `checagem ainda não respondida${guess}`;
  if (isRight(step.check, check)) return `acertou a checagem de primeira${guess}`;
  const missed = `errou a checagem (marcou ${marked(step.check.options, check)})`;
  if (stepPhase(step, answers) === "secondCase") return `${missed}, falta o segundo caso${guess}`;
  if (isFragile(step, answers)) return `${missed} e o segundo caso (marcou ${marked(step.secondCase.options, second)}): frágil${guess}`;
  return `${missed}, acertou o segundo caso${guess}`;
}

/** Uma linha por passo com a checagem respondida, das aulas mexidas por último para trás. Com `courseId`, só desse curso; sem, fora os arquivados. */
export async function recentStepLines(vault: VaultPort, courseId?: string): Promise<string[]> {
  const [file, { archived }] = await Promise.all([vault.readStepAnswers(), vault.readStudies()]);
  const lessons = Object.entries(file.lessons)
    .map(([key, steps]) => {
      const [course = "", lessonId = ""] = key.split("/");
      const last = Object.values(steps).flatMap(({ at }) => [at.check, at.second]).reduce<string>((latest, at) => (at !== undefined && at > latest ? at : latest), "");
      return { ref: { courseId: course, lessonId }, last };
    })
    .filter(({ ref, last }) => last !== "" && (courseId === undefined ? !archived.includes(ref.courseId) : ref.courseId === courseId))
    .sort((a, b) => b.last.localeCompare(a.last));

  const lines: string[] = [];
  for (const { ref } of lessons) {
    if (lines.length >= RECENT_STEPS) break;
    const lesson: Lesson | null = await vault.readLesson(ref).then((read) => (read.ok ? read.value : null));
    const steps = lesson?.steps ?? [];
    const answers = lessonStepAnswers(file, ref, steps);
    for (const step of steps) {
      if (answers[step.id]?.check !== undefined) lines.push(`- ${lessonRefKey(ref)}, passo ${JSON.stringify(step.title)}: ${describeStep(step, answers[step.id])}`);
    }
  }
  return lines.slice(0, RECENT_STEPS);
}
