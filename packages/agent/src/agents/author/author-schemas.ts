import { cardSchema, cardVariantSchema, checkOutlineConcepts, courseSchema, lessonSchema, lessonSourceSchema, outlineConceptsSchema, outlineItemSchema, rubricSchema } from "@tino/core";
import { z } from "zod";

const CONCEPTS_PER_LESSON = 2;
/** Acima disto, chutar sempre a mesma posição acerta a aula quase toda. */
const MAX_SAME_POSITION = 0.75;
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

function checkLessonDraft(draft: z.infer<typeof lessonDraftBase>, ctx: z.RefinementCtx) {
  if (draft.exercise.options && !draft.exercise.answerLabel) {
    ctx.addIssue({ code: "custom", path: ["exercise", "answerLabel"], message: "exercício com options exige answerLabel pedindo o porquê da escolha" });
  }
  const questions = choiceQuestions(draft);
  for (const { path, options, correct } of questions) {
    const right = options[correct]?.length ?? 0;
    const longestWrong = Math.max(...options.filter((_, i) => i !== correct).map((text) => text.length));
    if (right > longestWrong * LONGER_RATIO && right - longestWrong > LONGER_CHARS) {
      ctx.addIssue({ code: "custom", path: [...path, "options"], message: "a opção certa é visivelmente a mais longa; encurte-a ou dê às erradas o mesmo nível de detalhe" });
    }
  }
  const byPosition = Map.groupBy(questions, (question) => question.correct);
  for (const [position, same] of byPosition) {
    if (same.length / questions.length > MAX_SAME_POSITION) {
      ctx.addIssue({ code: "custom", path: [], message: `a opção certa está na posição ${position + 1} em ${same.length} de ${questions.length} perguntas; mude a ordem das opções de algumas e ajuste expectedOption e misconceptions` });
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
