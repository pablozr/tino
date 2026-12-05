import { z } from "zod";
import { conceptIdSchema, courseIdSchema } from "../shared/id.schema.ts";
import { misconceptionSchema } from "../mistake/mistake.schema.ts";

export const lessonIdSchema = z
  .string()
  .regex(/^\d{2}[a-z]?-[a-z0-9-]+$/, "id da aula deve seguir o padrão NN-assunto (ex.: 03-filas)");

export const exerciseKindSchema = z.enum(["decidir", "prever", "revisar", "explicar", "especificar"]);

export const rubricSchema = z.object({
  expectedOption: z.number().int().min(1).optional(),
  criteria: z.array(z.string().min(1)).min(1).max(6),
  explanation: z.string().min(1).optional(),
  misconceptions: z.array(misconceptionSchema).optional(),
});

function checkMisconceptions(rubric: z.infer<typeof rubricSchema>, options: string[] | undefined, ctx: z.RefinementCtx) {
  const { misconceptions, expectedOption } = rubric;
  if (!misconceptions) return;
  const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["rubric", "misconceptions"], message });
  if (!options) {
    issue("misconceptions só vale quando há options");
    return;
  }
  const seen = new Set<number>();
  for (const { option } of misconceptions) {
    if (option > options.length) issue(`a opção ${option} de misconceptions não existe`);
    else if (option === expectedOption) issue(`misconceptions não pode marcar a opção correta (${option})`);
    if (seen.has(option)) issue(`a opção ${option} aparece duas vezes em misconceptions`);
    seen.add(option);
  }
}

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
    checkMisconceptions(exercise.rubric, exercise.options, ctx);
  });

export const publicExerciseSchema = z.object(exerciseShape);

export const checkSchema = z.object({
  question: z.string().min(1),
  answer: z.string().min(1),
});

export const cardKindSchema = z.enum(["selecao", "texto"]);

export const cardSchema = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id do cartão deve usar letras minúsculas, números e hífens")
      .max(32)
      .refine((id) => id !== "check", 'o id "check" é reservado ao cartão derivado do check'),
    kind: cardKindSchema,
    prompt: z.string().min(1),
    options: z.array(z.string().min(1)).min(2).max(6).optional(),
    rubric: rubricSchema,
  })
  .superRefine((card, ctx) => {
    if (card.kind === "texto") {
      if (card.options) ctx.addIssue({ code: "custom", path: ["options"], message: "cartões de texto não aceitam options" });
      if (card.rubric.expectedOption !== undefined) {
        ctx.addIssue({ code: "custom", path: ["rubric", "expectedOption"], message: "cartões de texto não aceitam expectedOption" });
      }
      checkMisconceptions(card.rubric, card.options, ctx);
      return;
    }
    const expected = card.rubric.expectedOption;
    if (!card.options) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "cartões de seleção exigem options" });
    } else if (expected === undefined || expected > card.options.length) {
      ctx.addIssue({ code: "custom", path: ["rubric", "expectedOption"], message: `expectedOption deve estar entre 1 e ${card.options.length}` });
    }
    checkMisconceptions(card.rubric, card.options, ctx);
  });

export const cardsSchema = z
  .array(cardSchema)
  .min(3)
  .max(5)
  .refine((cards) => new Set(cards.map((c) => c.id)).size === cards.length, "ids de cartão repetidos");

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
  cards: cardsSchema.optional(),
});

export const lessonSchema = lessonFrontmatterSchema.extend({
  id: lessonIdSchema,
  explanation: z.string().min(1),
  example: z.string().min(1),
});

export const publicLessonSchema = lessonSchema.omit({ exercise: true, cards: true }).extend({ exercise: publicExerciseSchema });

export const lessonRefSchema = z.object({ courseId: courseIdSchema, lessonId: lessonIdSchema });

export const lessonMetaSchema = z.object({
  id: lessonIdSchema,
  title: z.string(),
  summary: z.string(),
  minutes: z.number(),
  hasCheck: z.boolean(),
});
