import type { z } from "zod";
import type { stepAnswersFileSchema, stepAnswersSchema, stepMoveSchema, storedStepAnswersSchema } from "./step-answers.schema.ts";

export type StepAnswers = z.infer<typeof stepAnswersSchema>;
/** Uma resposta do aluno a um passo. */
export type StepMove = z.infer<typeof stepMoveSchema>;
export type StoredStepAnswers = z.infer<typeof storedStepAnswersSchema>;
export type StepAnswersFile = z.infer<typeof stepAnswersFileSchema>;
