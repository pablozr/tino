import { cardSchema, cardVariantSchema, checkOutlineConcepts, courseSchema, lessonSchema, lessonSourceSchema, lessonStepSchema, outlineConceptsSchema, outlineItemSchema, rubricSchema, stepCheckSchema } from "@tino/core";
import type { Issue } from "@tino/core";
import { z } from "zod";

const CONCEPTS_PER_LESSON = 2;
/** Uma opção salta aos olhos quando passa da segunda mais longa nas duas medidas. */
const STANDOUT_RATIO = 1.2;
const STANDOUT_CHARS = 10;
/** "Marque a que salta aos olhos" vira atalho quando acerta nesta fração das vezes; menos casos que o mínimo podem ser acaso. */
const GIVEAWAY_SHARE = 2 / 3;
const MIN_GIVEAWAYS = 3;
/** Uma pergunta sozinha já se entrega a partir daqui. Em 15 aulas geradas, as diferenças pulam de 1,43 vez e 21 caracteres para 1,5 vez e 33. */
const GLARING_RATIO = 1.5;
const GLARING_CHARS = 30;

const explainedRubric = rubricSchema.required({ explanation: true });
const { kind: _cardKind, ...cardDraftShape } = cardSchema.shape;

/**
 * `options` por último, como em `prediction`. Com `why` depois, o modelo às vezes fechava a pergunta junto com as opções (`}]},"why"`),
 * as chaves deixavam de casar e o envio inteiro chegava ilegível, sem o resto da aula.
 */
const { options: stepOptions, ...stepQuestionShape } = stepCheckSchema.shape;
const stepCheckDraftSchema = z.object({ ...stepQuestionShape, options: stepOptions });

const lessonDraftBase = lessonSchema.omit({ id: true, sources: true }).extend({
  concepts: lessonSchema.shape.concepts.unwrap().max(CONCEPTS_PER_LESSON),
  steps: z.array(lessonStepSchema.extend({ check: stepCheckDraftSchema, secondCase: stepCheckDraftSchema })).min(1).max(3),
  exercise: z.object({ ...lessonSchema.shape.exercise.shape, rubric: explainedRubric }),
  cards: z.array(z.object({ ...cardDraftShape, rubric: explainedRubric, variant: z.object({ ...cardVariantSchema.shape, rubric: explainedRubric }) })).min(3).max(5),
});

type ChoiceQuestion = { path: string; options: string[]; correct: number };

/** Toda pergunta da aula com uma opção certa; `correct` começa em 0. */
function choiceQuestions({ steps, exercise, cards }: z.infer<typeof lessonDraftBase>): ChoiceQuestion[] {
  const marked = (path: ChoiceQuestion["path"], options: { text: string; correct: boolean }[]) => [{ path, options: options.map((o) => o.text), correct: options.findIndex((o) => o.correct) }];
  const numbered = (path: ChoiceQuestion["path"], { options, rubric }: { options?: string[]; rubric: { expectedOption?: number } }) =>
    options && rubric.expectedOption !== undefined ? [{ path, options, correct: rubric.expectedOption - 1 }] : [];
  return [
    ...steps.flatMap((step, i) => [
      ...(step.prediction ? marked(`steps[${i}].prediction`, step.prediction.options) : []),
      ...marked(`steps[${i}].check`, step.check.options),
      ...marked(`steps[${i}].secondCase`, step.secondCase.options),
    ]),
    ...numbered("exercise", exercise),
    ...cards.flatMap((card, i) => [...numbered(`cards[${i}]`, card), ...numbered(`cards[${i}].variant`, card.variant)]),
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
}

/** O tamanho da mais longa e da segunda, se a primeira salta aos olhos. */
function standout(options: string[]): { longest: number; second: number } | null {
  const [longest = 0, second = 0] = options.map((text) => text.length).toSorted((a, b) => b - a);
  return longest > second * STANDOUT_RATIO && longest - second > STANDOUT_CHARS ? { longest, second } : null;
}

/** Os grupos de opções em que o tamanho entrega a resposta: todos, se marcar a mais longa vira atalho na aula; senão, só os gritantes. */
export function lengthGiveaways(draft: z.infer<typeof lessonDraftBase>): Issue[] {
  const uneven = choiceQuestions(draft).flatMap((question) => {
    const sizes = standout(question.options);
    return sizes ? [{ ...question, ...sizes }] : [];
  });
  const giveaways = uneven.filter(({ options, correct, longest }) => options[correct]?.length === longest);
  const shortcut = giveaways.length >= MIN_GIVEAWAYS && giveaways.length / uneven.length >= GIVEAWAY_SHARE;
  const flagged = shortcut ? giveaways : giveaways.filter(({ longest, second }) => longest >= second * GLARING_RATIO && longest - second >= GLARING_CHARS);
  return flagged.map(({ path, longest, second }) => ({
    path: `${path}.options`,
    message: `a opção certa tem ${longest} caracteres e a maior errada, ${second}: dá para acertar pelo tamanho. Encurte a certa ou dê às erradas o mesmo nível de detalhe; mantenha a ordem das opções e qual delas é a certa`,
  }));
}

/** O formato de uma aula nova: mais exigente que o do cofre, que ainda aceita aulas antigas. O id vem do pedido e o tipo do cartão, da presença de opções. */
export const lessonDraftSchema = lessonDraftBase.superRefine(checkLessonDraft);

export const sourcedLessonDraftSchema = lessonDraftBase.extend({ sources: z.array(lessonSourceSchema).min(1).max(4) }).superRefine(checkLessonDraft);

/** O que o modelo escreve de um curso: id e data vêm do pedido. */
export const courseDraftSchema = courseSchema
  .pick({ title: true, goal: true, description: true })
  .extend({ outline: z.array(outlineItemSchema.extend({ concepts: outlineConceptsSchema.max(CONCEPTS_PER_LESSON) })).min(3).max(12).superRefine(checkOutlineConcepts) })
  .refine((draft) => new Set(draft.outline.map((o) => o.id)).size === draft.outline.length, { path: ["outline"], message: "ids de aula repetidos no outline" });
