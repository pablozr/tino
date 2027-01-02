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
/** Certa curta ("O ventilador") é mais comum e as diferenças não têm um vão claro: o corte é mais alto e, sozinho, pega 10 perguntas em 18 aulas geradas. */
const GLARING_SHORT_RATIO = 2;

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

type Edge = { size: number; next: number };

/** O tamanho da opção de um extremo e o da vizinha, se a diferença salta aos olhos. */
function standout(options: string[], end: "longest" | "shortest"): Edge | null {
  const sizes = options.map((text) => text.length).toSorted((a, b) => (end === "longest" ? b - a : a - b));
  const [size = 0, next = 0] = sizes;
  return differs({ size, next }, STANDOUT_RATIO, STANDOUT_CHARS + 1) ? { size, next } : null;
}

const differs = ({ size, next }: Edge, ratio: number, chars: number) => Math.max(size, next) >= Math.min(size, next) * ratio && Math.abs(size - next) >= chars;

/** Os grupos em que a certa é a do extremo: todos, se marcar esse extremo vira atalho na aula; senão, só os gritantes. */
function giveawaysAt(end: "longest" | "shortest", questions: ChoiceQuestion[], glaringRatio: number) {
  const uneven = questions.flatMap((question) => {
    const edge = standout(question.options, end);
    return edge ? [{ ...question, ...edge }] : [];
  });
  const giveaways = uneven.filter(({ options, correct, size }) => options[correct]?.length === size);
  const shortcut = giveaways.length >= MIN_GIVEAWAYS && giveaways.length / uneven.length >= GIVEAWAY_SHARE;
  return shortcut ? giveaways : giveaways.filter((edge) => differs(edge, glaringRatio, GLARING_CHARS));
}

/** As perguntas em que o tamanho entrega a resposta, por a certa ser muito mais longa ou muito mais curta que as erradas. */
export function lengthGiveaways(draft: z.infer<typeof lessonDraftBase>): Issue[] {
  const questions = choiceQuestions(draft);
  return [
    ...giveawaysAt("longest", questions, GLARING_RATIO).map(({ path, size, next }) => ({
      path: `${path}.options`,
      message: `a opção certa tem ${size} caracteres e a maior errada, ${next}: dá para acertar pelo tamanho. Encurte a certa ou dê às erradas o mesmo nível de detalhe; mantenha a ordem das opções e qual delas é a certa`,
    })),
    ...giveawaysAt("shortest", questions, GLARING_SHORT_RATIO).map(({ path, size, next }) => ({
      path: `${path}.options`,
      message: `a opção certa tem ${size} caracteres e a menor errada, ${next}: dá para acertar pelo tamanho. Tire das erradas a justificativa que a certa não tem ou dê à certa o mesmo nível de detalhe, sem entregar a resposta; mantenha a ordem das opções e qual delas é a certa`,
    })),
  ];
}

/** O formato de uma aula nova: mais exigente que o do cofre, que ainda aceita aulas antigas. O id vem do pedido e o tipo do cartão, da presença de opções. */
export const lessonDraftSchema = lessonDraftBase.superRefine(checkLessonDraft);

export const sourcedLessonDraftSchema = lessonDraftBase.extend({ sources: z.array(lessonSourceSchema).min(2).max(4) }).superRefine(checkLessonDraft);

/** O que o modelo escreve de um curso: id e data vêm do pedido. */
export const courseDraftSchema = courseSchema
  .pick({ title: true, goal: true, description: true })
  .extend({ outline: z.array(outlineItemSchema.extend({ concepts: outlineConceptsSchema.max(CONCEPTS_PER_LESSON) })).min(3).max(12).superRefine(checkOutlineConcepts) })
  .refine((draft) => new Set(draft.outline.map((o) => o.id)).size === draft.outline.length, { path: ["outline"], message: "ids de aula repetidos no outline" });
