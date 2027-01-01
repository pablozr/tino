import { cardSchema, checkOutlineConcepts, courseSchema, lessonSchema, outlineConceptsSchema, outlineItemSchema, rubricSchema } from "@tino/core";
import { z } from "zod";

const { kind: _cardKind, ...cardDraftShape } = cardSchema.shape;

/** O id da aula vem do pedido e o tipo do cartão vem da presença de opções. A explicação do exercício é exigida só de aula nova. */
export const lessonDraftSchema = lessonSchema.omit({ id: true }).extend({
  exercise: z.object({ ...lessonSchema.shape.exercise.shape, rubric: rubricSchema.required({ explanation: true }) }),
  cards: z.array(z.object(cardDraftShape)).min(3).max(5),
});

/** O que o modelo escreve de um curso: id e data vêm do pedido. */
export const courseDraftSchema = courseSchema
  .pick({ title: true, goal: true, description: true })
  .extend({ outline: z.array(outlineItemSchema.extend({ concepts: outlineConceptsSchema })).min(3).max(12).superRefine(checkOutlineConcepts) })
  .refine((draft) => new Set(draft.outline.map((o) => o.id)).size === draft.outline.length, { path: ["outline"], message: "ids de aula repetidos no outline" });
