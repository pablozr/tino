import type { LessonRef, LessonStep } from "@tino/core";
import { z } from "zod";

const option = z.number().int().min(1).max(3);

// As opções são guardadas pelo número original (1 a 3), nunca pela posição embaralhada na tela.
const stepAnswersSchema = z.object({
  prediction: z.union([option, z.literal("skipped")]).optional(),
  check: option.optional(),
  second: option.optional(),
  done: z.literal(true).optional(),
  /** As perguntas respondidas: se a aula mudar, a resposta antiga não vale para a pergunta nova. */
  asked: z.string().optional(),
});
const progressSchema = z.record(z.string(), stepAnswersSchema);

type StepAnswers = z.infer<typeof stepAnswersSchema>;
type StepProgress = z.infer<typeof progressSchema>;
type StepMove = { kind: "predict" | "check" | "second"; option: number } | { kind: "skipPrediction" } | { kind: "continue" };
type StepPhase = "prediction" | "check" | "secondCase" | "answered";

/** O que identifica uma pergunta: enunciado, opções e qual é a certa. Corrigir o porquê ou o conserto não faz dela outra pergunta. */
export const questionKey = ({ question, options }: LessonStep["check"] | NonNullable<LessonStep["prediction"]>) => JSON.stringify([question, options.map(({ text, correct }) => [text, correct])]);

/** O que o passo pergunta, para saber depois se a resposta guardada ainda é dele. */
export const askedIn = ({ prediction, check, secondCase }: LessonStep) => [prediction && questionKey(prediction), questionKey(check), questionKey(secondCase)].join();

const isRight = (question: LessonStep["check"], picked: number | undefined) => picked !== undefined && question.options[picked - 1]?.correct === true;

/** As respostas que ainda valem para as perguntas que a aula faz agora. */
export function currentProgress(steps: LessonStep[], progress: StepProgress): StepProgress {
  return Object.fromEntries(steps.flatMap((step) => {
    const answers = progress[step.id];
    return answers && answers.asked === askedIn(step) ? [[step.id, answers]] : [];
  }));
}

export function stepPhase(step: LessonStep, answers: StepAnswers): StepPhase {
  if (step.prediction && answers.prediction === undefined) return "prediction";
  if (answers.check === undefined) return "check";
  return isRight(step.check, answers.check) || answers.second !== undefined ? "answered" : "secondCase";
}

/** Errou a checagem e o segundo caso: segue em frente, mas o passo fica marcado para rever. */
export function isFragile(step: LessonStep, answers: StepAnswers): boolean {
  return answers.second !== undefined && !isRight(step.check, answers.check) && !isRight(step.secondCase, answers.second);
}

/** Aplica um lance do aluno. Lance fora de hora não muda nada: a primeira resposta vale. */
export function advance(step: LessonStep, answers: StepAnswers, move: StepMove): StepAnswers {
  const phase = stepPhase(step, answers);
  if (move.kind === "predict" && phase === "prediction") return { ...answers, prediction: move.option };
  if (move.kind === "skipPrediction" && phase === "prediction") return { ...answers, prediction: "skipped" };
  if (move.kind === "check" && phase === "check") return { ...answers, check: move.option };
  if (move.kind === "second" && phase === "secondCase") return { ...answers, second: move.option };
  if (move.kind === "continue" && phase === "answered") return { ...answers, done: true };
  return answers;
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
