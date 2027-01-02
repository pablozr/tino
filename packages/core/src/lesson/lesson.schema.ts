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

function checkMisconceptions(rubric: z.infer<typeof rubricSchema>, options: string[] | undefined, ctx: z.RefinementCtx, path: string[] = []) {
  const { misconceptions, expectedOption } = rubric;
  if (!misconceptions) return;
  const issue = (message: string) => ctx.addIssue({ code: "custom", path: [...path, "rubric", "misconceptions"], message });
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

const exactlyOneCorrect = (options: { correct: boolean }[]) => options.filter((option) => option.correct).length === 1;
const ONE_CORRECT = "marque exatamente uma opção com correct: true";
const distinctTexts = (options: { text: string }[]) => new Set(options.map((option) => option.text.trim())).size === options.length;
const REPEATED_OPTIONS = "opções com o mesmo texto";

const predictionSchema = z.object({
  question: z.string().min(1),
  options: z
    .array(z.object({ text: z.string().min(1), correct: z.boolean() }))
    .length(3)
    .refine(exactlyOneCorrect, ONE_CORRECT)
    .refine(distinctTexts, REPEATED_OPTIONS),
});

const stepCheckOptionSchema = z
  .object({ text: z.string().min(1), correct: z.boolean(), repair: z.string().min(1).optional() })
  .superRefine((option, ctx) => {
    if (!option.correct && option.repair === undefined) ctx.addIssue({ code: "custom", path: ["repair"], message: "toda opção errada exige repair" });
    if (option.correct && option.repair !== undefined) ctx.addIssue({ code: "custom", path: ["repair"], message: "a opção correta não aceita repair; use why" });
  });

export const stepCheckSchema = z.object({
  question: z.string().min(1),
  options: z.array(stepCheckOptionSchema).length(3).refine(exactlyOneCorrect, ONE_CORRECT).refine(distinctTexts, REPEATED_OPTIONS),
  why: z.string().min(1),
});

const stepShape = {
  id: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id do passo deve usar letras minúsculas, números e hífens")
    .max(32),
  title: z.string().min(1),
  prediction: predictionSchema.optional(),
  check: stepCheckSchema,
  secondCase: stepCheckSchema,
};

const uniqueStepIds = (steps: { id: string }[]) => new Set(steps.map((step) => step.id)).size === steps.length;
const REPEATED_STEP_IDS = "ids de passo repetidos";

export const lessonStepSchema = z.object({ ...stepShape, text: z.string().min(1) });

export const cardKindSchema = z.enum(["selecao", "texto"]);

const cardQuestionShape = {
  prompt: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(6).optional(),
  rubric: rubricSchema,
};

/** Segundo caso da mesma ideia, do mesmo tipo do cartão. */
export const cardVariantSchema = z.object(cardQuestionShape);

function checkCardQuestion(kind: z.infer<typeof cardKindSchema>, { options, rubric }: z.infer<typeof cardVariantSchema>, ctx: z.RefinementCtx, path: string[] = []) {
  const issue = (field: string[], message: string) => ctx.addIssue({ code: "custom", path: [...path, ...field], message });
  const expected = rubric.expectedOption;
  if (kind === "texto") {
    if (options) issue(["options"], "cartões de texto não aceitam options");
    if (expected !== undefined) issue(["rubric", "expectedOption"], "cartões de texto não aceitam expectedOption");
  } else if (!options) {
    issue(["options"], "cartões de seleção exigem options");
  } else if (expected === undefined || expected > options.length) {
    issue(["rubric", "expectedOption"], `expectedOption deve estar entre 1 e ${options.length}`);
  }
  checkMisconceptions(rubric, options, ctx, path);
}

export const cardSchema = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id do cartão deve usar letras minúsculas, números e hífens")
      .max(32)
      .refine((id) => id !== "check", 'o id "check" é reservado ao cartão derivado do check'),
    kind: cardKindSchema,
    ...cardQuestionShape,
    variant: cardVariantSchema.optional(),
  })
  .superRefine((card, ctx) => {
    checkCardQuestion(card.kind, card, ctx);
    if (card.variant) checkCardQuestion(card.kind, card.variant, ctx, ["variant"]);
  });

export const cardsSchema = z
  .array(cardSchema)
  .min(3)
  .max(5)
  .refine((cards) => new Set(cards.map((c) => c.id)).size === cards.length, "ids de cartão repetidos");

/** Página lida para escrever a aula. */
export const lessonSourceSchema = z.object({
  title: z.string().min(1),
  url: z.url({ protocol: /^https$/ }),
  /** Data ou versão do que foi lido: "versão 4.2", "2026-10". */
  asOf: z.string().min(1).max(60),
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
  /** O texto de cada passo fica no corpo do arquivo, na seção "## Passo: <id>". */
  steps: z.array(z.object(stepShape)).min(1).max(3).refine(uniqueStepIds, REPEATED_STEP_IDS).optional(),
  sources: z.array(lessonSourceSchema).min(1).max(6).optional(),
  exercise: exerciseSchema,
  check: checkSchema.optional(),
  cards: cardsSchema.optional(),
});

export const lessonSchema = lessonFrontmatterSchema.extend({
  id: lessonIdSchema,
  /** Com `steps`, é a abertura: o problema que a aula resolve. Sem, é a explicação inteira. */
  explanation: z.string().min(1),
  /** Com `steps`, é o fechamento: o caso completo, o limite e a alternativa. */
  example: z.string().min(1),
  steps: z.array(lessonStepSchema).min(1).max(3).refine(uniqueStepIds, REPEATED_STEP_IDS).optional(),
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
