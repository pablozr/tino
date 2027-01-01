import { cardSchema, cardVariantSchema, checkOutlineConcepts, courseSchema, lessonSchema, lessonSourceSchema, outlineConceptsSchema, outlineItemSchema, rubricSchema } from "@tino/core";
import { z } from "zod";

const CONCEPTS_PER_LESSON = 2;
/** Poucos casos não viram pista na aula, e o reparo reescreve tudo: leva minutos. */
const MAX_LONGER_SHARE = 0.25;
/** A certa só denuncia a resposta quando passa da maior errada nas duas medidas. */
const LONGER_RATIO = 1.4;
const LONGER_CHARS = 15;

const explainedRubric = rubricSchema.required({ explanation: true });
const { kind: _cardKind, ...cardDraftShape } = cardSchema.shape;

const lessonDraftBase = lessonSchema.omit({ id: true, sources: true }).extend({
  concepts: lessonSchema.shape.concepts.unwrap().max(CONCEPTS_PER_LESSON),
  steps: lessonSchema.shape.steps.unwrap(),
  exercise: z.object({ ...lessonSchema.shape.exercise.shape, rubric: explainedRubric }),
  cards: z.array(z.object({ ...cardDraftShape, rubric: explainedRubric, variant: z.object({ ...cardVariantSchema.shape, rubric: explainedRubric }) })).min(3).max(5),
});

type ChoiceQuestion = { path: (string | number)[]; options: string[]; correct: number };

/** Toda pergunta da aula com uma opção certa; `correct` começa em 0. */
function choiceQuestions({ steps, exercise, cards }: z.infer<typeof lessonDraftBase>): ChoiceQuestion[] {
  const marked = (path: ChoiceQuestion["path"], options: { text: string; correct: boolean }[]) => [{ path, options: options.map((o) => o.text), correct: options.findIndex((o) => o.correct) }];
  const numbered = (path: ChoiceQuestion["path"], { options, rubric }: { options?: string[]; rubric: { expectedOption?: number } }) =>
    options && rubric.expectedOption !== undefined ? [{ path, options, correct: rubric.expectedOption - 1 }] : [];
  return [
    ...steps.flatMap((step, i) => [
      ...(step.prediction ? marked(["steps", i, "prediction"], step.prediction.options) : []),
      ...marked(["steps", i, "check"], step.check.options),
      ...marked(["steps", i, "secondCase"], step.secondCase.options),
    ]),
    ...numbered(["exercise"], exercise),
    ...cards.flatMap((card, i) => [...numbered(["cards", i], card), ...numbered(["cards", i, "variant"], card.variant)]),
  ];
}

/** Sem o nome do erro, a resposta errada não vira padrão a rever. */
function checkNamedMistakes({ exercise, cards }: z.infer<typeof lessonDraftBase>, ctx: z.RefinementCtx) {
  const choices = [
    { path: ["exercise"], ...exercise },
    ...cards.flatMap((card, i) => [{ path: ["cards", i], ...card }, { path: ["cards", i, "variant"], ...card.variant }]),
  ];
  for (const { path, options, rubric } of choices) {
    const named = rubric.misconceptions?.map(({ option }) => option) ?? [];
    const missing = (options ?? []).map((_, i) => i + 1).filter((option) => option !== rubric.expectedOption && !named.includes(option));
    if (missing.length > 0) ctx.addIssue({ code: "custom", path: [...path, "rubric", "misconceptions"], message: `falta nomear o erro de raciocínio das opções erradas: ${missing.join(", ")}` });
  }
}

function checkLessonDraft(draft: z.infer<typeof lessonDraftBase>, ctx: z.RefinementCtx) {
  checkNamedMistakes(draft, ctx);
  if (draft.exercise.options && !draft.exercise.answerLabel) {
    ctx.addIssue({ code: "custom", path: ["exercise", "answerLabel"], message: "exercício com options exige answerLabel pedindo o porquê da escolha" });
  }
  const questions = choiceQuestions(draft);
  const longer = questions.filter(({ options, correct }) => {
    const right = options[correct]?.length ?? 0;
    const longestWrong = Math.max(...options.filter((_, i) => i !== correct).map((text) => text.length));
    return right > longestWrong * LONGER_RATIO && right - longestWrong > LONGER_CHARS;
  });
  if (longer.length / questions.length > MAX_LONGER_SHARE) {
    for (const { path } of longer) {
      ctx.addIssue({ code: "custom", path: [...path, "options"], message: "a opção certa é visivelmente a mais longa; encurte-a ou dê às erradas o mesmo nível de detalhe" });
    }
  }
}

/** O formato de uma aula nova: mais exigente que o do cofre, que ainda aceita aulas antigas. O id vem do pedido e o tipo do cartão, da presença de opções. */
export const lessonDraftSchema = lessonDraftBase.superRefine(checkLessonDraft);

export const sourcedLessonDraftSchema = lessonDraftBase.extend({ sources: z.array(lessonSourceSchema).min(2).max(4) }).superRefine(checkLessonDraft);

/** O que o modelo escreve de um curso: id e data vêm do pedido. */
export const courseDraftSchema = courseSchema
  .pick({ title: true, goal: true, description: true })
  .extend({ outline: z.array(outlineItemSchema.extend({ concepts: outlineConceptsSchema.max(CONCEPTS_PER_LESSON) })).min(3).max(12).superRefine(checkOutlineConcepts) })
  .refine((draft) => new Set(draft.outline.map((o) => o.id)).size === draft.outline.length, { path: ["outline"], message: "ids de aula repetidos no outline" });
