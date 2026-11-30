import { z } from "zod";
import { conceptIdSchema, courseIdSchema } from "../shared/id.schema.ts";

export const lessonIdSchema = z
  .string()
  .regex(/^\d{2}[a-z]?-[a-z0-9-]+$/, "id da aula deve seguir o padrão NN-assunto (ex.: 03-filas)");

export const exerciseKindSchema = z.enum(["decidir", "prever", "revisar", "explicar", "especificar"]);

export const rubricSchema = z.object({
  expectedOption: z.number().int().min(1).optional(),
  criteria: z.array(z.string().min(1)).min(1).max(6),
  explanation: z.string().min(1).optional(),
});

const exerciseShape = {
  kind: exerciseKindSchema,
  prompt: z.string().min(1),
  context: z.string().min(1).optional(),
  options: z.array(z.string().min(1)).min(2).max(6).optional(),
  answerLabel: z.string().min(1).optional(),
};

export const exerciseSchema = z
  .object({ ...exerciseShape, rubric: rubricSchema })
  .superRefine((exercise, ctx) => {
    const needsOptions = exercise.kind === "decidir" || exercise.kind === "prever";
    if (needsOptions && !exercise.options) {
      ctx.addIssue({ code: "custom", path: ["options"], message: `exercícios do tipo "${exercise.kind}" exigem options` });
    }
    if (!needsOptions && exercise.options) {
      ctx.addIssue({ code: "custom", path: ["options"], message: `exercícios do tipo "${exercise.kind}" não aceitam options` });
    }
    const expected = exercise.rubric.expectedOption;
    if (expected !== undefined) {
      if (!exercise.options) {
        ctx.addIssue({ code: "custom", path: ["rubric", "expectedOption"], message: "expectedOption só vale quando há options" });
      } else if (expected > exercise.options.length) {
        ctx.addIssue({ code: "custom", path: ["rubric", "expectedOption"], message: `expectedOption deve estar entre 1 e ${exercise.options.length}` });
      }
    }
  });

export const publicExerciseSchema = z.object(exerciseShape);

export const checkSchema = z.object({
  question: z.string().min(1),
  answer: z.string().min(1),
});

export const lessonFrontmatterSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  objective: z.string().min(1),
  prerequisites: z.array(lessonIdSchema).optional(),
  minutes: z.number().int().min(5).max(40),
  concepts: z
    .array(conceptIdSchema)
    .min(1)
    .max(8)
    .refine((ids) => new Set(ids).size === ids.length, "conceitos repetidos")
    .optional(),
  exercise: exerciseSchema,
  check: checkSchema.optional(),
});

export const lessonSchema = lessonFrontmatterSchema.extend({
  id: lessonIdSchema,
  explanation: z.string().min(1),
  example: z.string().min(1),
});

export const publicLessonSchema = lessonSchema.omit({ exercise: true }).extend({ exercise: publicExerciseSchema });

export const lessonRefSchema = z.object({ courseId: courseIdSchema, lessonId: lessonIdSchema });

export const lessonMetaSchema = z.object({
  id: lessonIdSchema,
  title: z.string(),
  summary: z.string(),
  minutes: z.number(),
  hasCheck: z.boolean(),
});
