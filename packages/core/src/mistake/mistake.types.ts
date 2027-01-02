import type { z } from "zod";
import type { LessonStep } from "../lesson/lesson.types.ts";
import type { StoredStepAnswers } from "../lesson/step-answers.types.ts";
import type { assessmentMistakeSchema, mistakePatternSchema, misconceptionSchema } from "./mistake.schema.ts";
import type { recurringMistakeSchema, recurringMistakesQuerySchema } from "./recurring-mistake.schema.ts";

export type MistakePattern = z.infer<typeof mistakePatternSchema>;
export type Misconception = z.infer<typeof misconceptionSchema>;
export type AssessmentMistake = z.infer<typeof assessmentMistakeSchema>;

/** Erro que o aluno cometeu e ainda não provou ter corrigido, com a ocorrência mais recente. */
export type OpenMistake = MistakePattern & {
  count: number;
  lastAt: string;
  lessonId: string;
  source: "exercise" | "card";
  question: string;
  /** Texto da opção escolhida; `null` quando a pergunta não tem opções. */
  option: string | null;
  text: string;
};

/** Passo de aula em que o aluno errou a checagem e o segundo caso. */
export type FragileStep = {
  courseId: string;
  lessonId: string;
  step: LessonStep;
  answers: StoredStepAnswers;
  /** Quando respondeu o segundo caso. */
  at: string;
};

export type RecurringMistake = z.infer<typeof recurringMistakeSchema>;
export type RecurringMistakesQuery = z.input<typeof recurringMistakesQuerySchema>;
