import { optionOrder } from "@tino/core";
import type { Lesson, PublicLesson, Rubric } from "@tino/core";

/** O que vem depois do número e muda o sentido dele: decimal, porcentagem, intervalo ou mais um item de lista. */
const NOT_ALONE = "(?![\\wªº%]|[.,]\\d|\\s*(?:a|até|to|ou|or|e|and|[-–,])\\s*\\d)";
/** "opção 2" e "opções 1, 2 e 3": as únicas citações renumeradas. Qualquer outra deixa a pergunta na ordem escrita. */
const CITATION = new RegExp(`\\b(?:(?:opção|opcao|option)\\s+[1-6]|(?:opções|opcoes|options)\\s+[1-6](?:(?:,|,?\\s+(?:e|ou|and|or))\\s+[1-6])*)${NOT_ALONE}`, "gi");
/**
 * Outro jeito de apontar uma opção pelo número: "a 1 confunde...", "o plano 3", "(1 e 3)", "2 ignora...". Roda no texto sem acento e
 * sem as citações acima. Na dúvida a pergunta fica na ordem escrita: um gabarito que explica a opção errada é pior que a posição repetida.
 */
const LOOSE_NUMBER = new RegExp(
  [
    "\\b(?:as?|nas?|das?|pelas?|em|the|in|numeros?|escolhe|marca|chooses?|picks?|planos?|propostas?|vers(?:ao|oes)|casos?|hipoteses?|estrategias?|soluc(?:ao|oes)|cenarios?|plans?|proposals?|versions?|cases?)\\s+[1-6]\\b(?!%|[.,]\\d)",
    "(?:^|[.;:!?]\\s+)[1-6]\\s+[a-z]",
    "\\(\\s*[1-6](?:\\s*(?:,|e|ou|and|or)\\s*[1-6])*\\s*\\)",
  ].join("|"),
  "i",
);

type Question = Pick<PublicLesson["exercise"], "prompt" | "context" | "answerLabel" | "options"> & { rubric: Rubric };

const rewriteRubric = (rubric: Rubric, rewrite: (text: string) => string): Rubric => ({
  ...rubric,
  criteria: rubric.criteria.map(rewrite),
  ...(rubric.explanation === undefined ? {} : { explanation: rewrite(rubric.explanation) }),
  ...(rubric.misconceptions === undefined ? {} : { misconceptions: rubric.misconceptions.map((m) => ({ ...m, label: rewrite(m.label) })) }),
});

function spread<Q extends Question>(question: Q, seed: string): Q {
  const { options, rubric } = question;
  if (!options || rubric.expectedOption === undefined) return question;
  let safe = true;
  const unnumbered = rewriteRubric(rubric, (text) => {
    const rest = text.replace(CITATION, (citation) => {
      if ((citation.match(/\d/g) ?? []).some((n) => Number(n) > options.length)) safe = false;
      return "opção citada";
    });
    if (LOOSE_NUMBER.test(rest.normalize("NFKD").replace(/\p{M}/gu, ""))) safe = false;
    return rest;
  });
  if (!safe) return question;
  // Se sobrou outra citação da ordem ("a primeira", "opção B"), optionOrder devolve a original.
  const order = optionOrder({ ...question, options, rubric: unnumbered }, seed);
  const moved = (option: number) => order.indexOf(option) + 1;
  const renumbered = rewriteRubric(rubric, (text) => text.replace(CITATION, (citation) => citation.replace(/\d/g, (n) => String(moved(Number(n))))));
  return {
    ...question,
    options: order.map((original) => options[original - 1]!),
    rubric: {
      ...renumbered,
      expectedOption: moved(rubric.expectedOption),
      ...(renumbered.misconceptions && { misconceptions: renumbered.misconceptions.map((m) => ({ ...m, option: moved(m.option) })).toSorted((a, b) => a.option - b.option) }),
    },
  };
}

/**
 * Sorteia o lugar da opção certa antes de gravar, sempre igual para a mesma aula. A tela também embaralha, mas desiste quando
 * o gabarito cita "opção 2", o que o autor faz em quase todo cartão; aqui a citação muda junto com a opção.
 * Os passos ficam de fora: neles a certa vai marcada na própria opção, e a tela sempre embaralha.
 */
export function spreadAnswerPositions(lesson: Lesson, seed: string): Lesson {
  return {
    ...lesson,
    exercise: spread(lesson.exercise, `${seed}#exercise`),
    ...(lesson.cards && {
      cards: lesson.cards.map((card) => ({
        ...spread(card, `${seed}#${card.id}`),
        ...(card.variant && { variant: spread(card.variant, `${seed}#${card.id}/variant`) }),
      })),
    }),
  };
}
