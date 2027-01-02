import type { LessonRef, LessonStep, StepAnswers, StepMove } from "@tino/core";
import { answerStep, askedIn, currentProgress, stepAnswersSchema, stepPhase } from "@tino/core/lesson/step-answers.schema.ts";
import { z } from "zod";

/** A cópia deste navegador: as respostas, que também vão para o cofre, e o que é só da tela. */
const localAnswersSchema = stepAnswersSchema.extend({
  /** O aluno clicou em continuar. */
  done: z.literal(true).optional(),
  /** As perguntas respondidas: se a aula mudar, a resposta antiga não vale para a pergunta nova. */
  asked: z.string().optional(),
});
const progressSchema = z.record(z.string(), localAnswersSchema);

type LocalAnswers = z.infer<typeof localAnswersSchema>;
type StepProgress = z.infer<typeof progressSchema>;

/** Aplica um lance do aluno. Lance fora de hora não muda nada: a primeira resposta vale. */
export function advance(step: LessonStep, answers: LocalAnswers, move: StepMove | { kind: "continue" }): LocalAnswers {
  if (move.kind !== "continue") return answerStep(step, answers, move);
  return stepPhase(step, answers) === "answered" ? { ...answers, done: true } : answers;
}

const movesOf = ({ prediction, check, second }: StepAnswers): StepMove[] => [
  ...(prediction === undefined ? [] : [prediction === "skipped" ? { kind: "skipPrediction" as const } : { kind: "predict" as const, option: prediction }]),
  ...(check === undefined ? [] : [{ kind: "check" as const, option: check }]),
  ...(second === undefined ? [] : [{ kind: "second" as const, option: second }]),
];

/**
 * Junta o que o servidor guardou com a cópia deste navegador. O servidor vence; o que só existe aqui entra por cima e sai em
 * `pending`, na ordem em que deve ser enviado. Passo respondido noutro navegador já conta como concluído.
 */
export function mergeProgress(steps: LessonStep[], local: StepProgress, server: Record<string, StepAnswers> = {}) {
  const progress: StepProgress = {};
  const pending: { step: LessonStep; move: StepMove }[] = [];
  const mine = currentProgress(steps, local);
  steps.forEach((step, index) => {
    const here = mine[step.id];
    if (!here && !server[step.id]) return;
    let answers: LocalAnswers = { ...server[step.id], asked: askedIn(step) };
    for (const move of movesOf(here ?? {})) {
      const after = answerStep(step, answers, move);
      if (after !== answers) pending.push({ step, move });
      answers = after;
    }
    const movedOn = !here || here.done || steps.slice(index + 1).some(({ id }) => server[id]);
    progress[step.id] = movedOn ? advance(step, answers, { kind: "continue" }) : answers;
  });
  return { progress, pending };
}

export function stepsDone(steps: LessonStep[], progress: StepProgress): boolean {
  return steps.every((step) => progress[step.id]?.done);
}

/** Quantos passos já aparecem: os concluídos e o primeiro em aberto. */
export function openSteps(steps: LessonStep[], progress: StepProgress): number {
  const current = steps.findIndex((step) => !progress[step.id]?.done);
  return current === -1 ? steps.length : current + 1;
}

/** Quem já respondeu o exercício ou concluiu a aula relê tudo, mesmo noutro navegador, sem refazer os passos. */
export function releaseAll(steps: LessonStep[], progress: StepProgress): StepProgress {
  return Object.fromEntries(
    steps.map((step) => {
      const answers = progress[step.id] ?? {};
      return [step.id, { ...answers, prediction: answers.prediction ?? "skipped", done: true as const }];
    }),
  );
}

export const storageKey = (ref: LessonRef) => `tino.lesson.steps:${ref.courseId}/${ref.lessonId}`;

export function readProgress(ref: LessonRef): StepProgress {
  try {
    return progressSchema.catch({}).parse(JSON.parse(localStorage.getItem(storageKey(ref)) ?? "{}"));
  } catch {
    return {};
  }
}

/** Sem armazenamento devolve falso: os passos funcionam igual, só não retomam depois de recarregar. */
export function saveProgress(ref: LessonRef, progress: StepProgress): boolean {
  try {
    localStorage.setItem(storageKey(ref), JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
