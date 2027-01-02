import { z } from "zod";
import { lessonKeySchema } from "../progress/progress.schema.ts";
import { isoDateTimeSchema } from "../shared/id.schema.ts";
import type { LessonStep, StepCheck } from "./lesson.types.ts";

/** Número original da opção (1 a 3), nunca a posição embaralhada na tela. */
const option = z.number().int().min(1).max(3);

export const stepAnswersSchema = z.object({
  prediction: z.union([option, z.literal("skipped")]).optional(),
  check: option.optional(),
  second: option.optional(),
});

export const stepMoveSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("predict"), option }),
  z.object({ kind: z.literal("skipPrediction") }),
  z.object({ kind: z.literal("check"), option }),
  z.object({ kind: z.literal("second"), option }),
]);

/** As respostas de um passo no cofre: só o que foi marcado. Certo ou errado sai da aula, nunca daqui. */
export const storedStepAnswersSchema = stepAnswersSchema.extend({
  /** As perguntas respondidas (askedIn): se a aula mudar, a resposta antiga não vale para a pergunta nova. */
  asked: z.string().min(1),
  /** Quando cada resposta chegou. */
  at: z.object({ prediction: isoDateTimeSchema.optional(), check: isoDateTimeSchema.optional(), second: isoDateTimeSchema.optional() }),
});

/** passos.json: por "curso/aula" e id do passo. */
export const stepAnswersFileSchema = z.object({
  version: z.literal(1),
  lessons: z.record(lessonKeySchema, z.record(z.string(), storedStepAnswersSchema)),
});

// As regras ficam aqui, e não num .rules.ts, porque a tela e o servidor usam as mesmas e o web só importa esquemas do core.

type StepAnswers = z.infer<typeof stepAnswersSchema>;
type StepMove = z.infer<typeof stepMoveSchema>;
type StepPhase = "prediction" | "check" | "secondCase" | "answered";

export const emptyStepAnswers = (): z.infer<typeof stepAnswersFileSchema> => ({ version: 1, lessons: {} });

/** O que identifica uma pergunta: enunciado, opções e qual é a certa. Corrigir o porquê ou o conserto não faz dela outra pergunta. */
export const questionKey = ({ question, options }: StepCheck | NonNullable<LessonStep["prediction"]>) => JSON.stringify([question, options.map(({ text, correct }) => [text, correct])]);

/** O que o passo pergunta, para saber depois se a resposta guardada ainda é dele. */
export const askedIn = ({ prediction, check, secondCase }: LessonStep) => [prediction && questionKey(prediction), questionKey(check), questionKey(secondCase)].join();

export const isRight = (question: StepCheck, picked: number | undefined) => picked !== undefined && question.options[picked - 1]?.correct === true;

/** As respostas que ainda valem para as perguntas que a aula faz agora. */
export function currentProgress<A extends { asked?: string }>(steps: LessonStep[], progress: Record<string, A>): Record<string, A> {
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

/** Aplica uma resposta. Fora de hora devolve o mesmo objeto: a primeira resposta vale. */
export function answerStep<A extends StepAnswers>(step: LessonStep, answers: A, move: StepMove): A {
  const phase = stepPhase(step, answers);
  if (move.kind === "predict" && phase === "prediction") return { ...answers, prediction: move.option };
  if (move.kind === "skipPrediction" && phase === "prediction") return { ...answers, prediction: "skipped" };
  if (move.kind === "check" && phase === "check") return { ...answers, check: move.option };
  if (move.kind === "second" && phase === "secondCase") return { ...answers, second: move.option };
  return answers;
}

/** A pergunta que cada resposta responde, com o nome que ela tem no que fica guardado. */
export const answeredField = { predict: "prediction", skipPrediction: "prediction", check: "check", second: "second" } as const satisfies Record<StepMove["kind"], keyof StepAnswers>;
