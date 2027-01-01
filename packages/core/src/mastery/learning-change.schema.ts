import { z } from "zod";
import { lessonRefSchema } from "../lesson/lesson.schema.ts";

/** Um cartão citado como prova do que mudou, com a pergunta que o aluno viu. */
export const cardChangeSchema = z.object({ lessonRef: lessonRefSchema, cardId: z.string().min(1), prompt: z.string().min(1) });

/** No máximo um de cada; sem caso, a chave não vem. */
export const learningChangesSchema = z.object({ firmed: cardChangeSchema.optional(), failing: cardChangeSchema.optional() });
