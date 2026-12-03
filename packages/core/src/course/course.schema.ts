import { z } from "zod";
import { conceptIdSchema, courseIdSchema, isoDateSchema } from "../shared/id.schema.ts";
import { lessonIdSchema, lessonMetaSchema } from "../lesson/lesson.schema.ts";

export const outlineConceptSchema = z.object({
  id: conceptIdSchema,
  label: z.string().trim().min(1).max(60),
  requires: z.array(conceptIdSchema).max(4).optional(),
});

export const outlineConceptsSchema = z
  .array(outlineConceptSchema)
  .min(1)
  .max(8)
  .refine((concepts) => new Set(concepts.map((c) => c.id)).size === concepts.length, "conceitos repetidos no item");

export const outlineItemSchema = z.object({
  id: lessonIdSchema,
  title: z.string().min(1),
  minutes: z.number().int().min(5).max(40).optional(),
  concepts: outlineConceptsSchema.optional(),
});

/** Cada conceito é declarado uma vez no curso e só depende de conceitos declarados antes, o que exclui ciclos. */
export function checkOutlineConcepts(outline: { concepts?: { id: string; requires?: string[] }[] }[], ctx: z.RefinementCtx): void {
  const declared = new Set<string>();
  outline.forEach((item, i) => {
    (item.concepts ?? []).forEach((concept, j) => {
      if (declared.has(concept.id)) {
        ctx.addIssue({ code: "custom", path: [i, "concepts", j, "id"], message: `o conceito "${concept.id}" já foi declarado em outro item` });
      }
      const seen = new Set<string>();
      (concept.requires ?? []).forEach((req, k) => {
        if (!declared.has(req)) {
          ctx.addIssue({ code: "custom", path: [i, "concepts", j, "requires", k], message: `${req} precisa ser declarado antes de ${concept.id}` });
        }
        if (seen.has(req)) {
          ctx.addIssue({ code: "custom", path: [i, "concepts", j, "requires", k], message: `${req} repetido em requires de ${concept.id}` });
        }
        seen.add(req);
      });
      declared.add(concept.id);
    });
  });
}

export const courseFrontmatterSchema = z.object({
  title: z.string().min(1),
  goal: z.string().min(1),
  createdAt: isoDateSchema,
  outline: z.array(outlineItemSchema).superRefine(checkOutlineConcepts),
});

export const courseSchema = courseFrontmatterSchema.extend({
  id: courseIdSchema,
  description: z.string(),
});

export const courseSummarySchema = z.object({
  id: courseIdSchema,
  title: z.string(),
  goal: z.string(),
  lessons: z.array(lessonMetaSchema.extend({ written: z.literal(true) })),
  planned: z.array(outlineItemSchema),
  total: z.number().int().min(0),
});

/** Conceitos que o modelo devolve para os itens do plano que ainda não os tinham. */
export const conceptMapDraftSchema = z.object({
  outline: z.array(z.object({ id: lessonIdSchema, concepts: outlineConceptsSchema })),
});
