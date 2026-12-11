import { cardsSchema, checkOutlineConcepts, courseSchema, lessonSchema, outlineConceptsSchema, outlineItemSchema } from "@tino/core";
import { z } from "zod";

/** O que o modelo escreve: o que o core já exige de uma aula, menos o id (vem do pedido), e com cartões de revisão obrigatórios. */
export const lessonDraftSchema = lessonSchema.omit({ id: true }).extend({ cards: cardsSchema });

/** O que o modelo escreve de um curso: id e data vêm do pedido. */
export const courseDraftSchema = courseSchema
  .pick({ title: true, goal: true, description: true })
  .extend({ outline: z.array(outlineItemSchema.extend({ concepts: outlineConceptsSchema })).min(3).max(12).superRefine(checkOutlineConcepts) })
  .refine((draft) => new Set(draft.outline.map((o) => o.id)).size === draft.outline.length, { path: ["outline"], message: "ids de aula repetidos no outline" });
