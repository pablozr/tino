import { describe, expect, it } from "vitest";
import { lessonCards, lessonRefKey, revealRubric, toPublicLesson } from "./lesson.rules.ts";
import { cardSchema, cardsSchema, lessonFrontmatterSchema, lessonSchema, publicLessonSchema } from "./lesson.schema.ts";
import { sampleCards, sampleLesson, sampleSteps } from "./lesson.test-data.ts";
import type { LessonStep } from "./lesson.types.ts";

describe("regras da aula", () => {
  it("a aula pública não contém a régua", () => {
    const lesson = sampleLesson();
    const json = JSON.stringify(toPublicLesson(lesson));
    expect(json).not.toContain("rubric");
    expect(json).not.toContain("expectedOption");
    expect(json).not.toContain("Cita reentrega");
    expect(revealRubric(lesson)).toEqual(lesson.exercise.rubric);
  });

  it("monta a chave", () => {
    expect(lessonRefKey({ courseId: "sd", lessonId: "03-filas" })).toBe("sd/03-filas");
  });

  it("a aula pública não traz os cartões", () => {
    const json = JSON.stringify(toPublicLesson(sampleLesson({ cards: sampleCards() })));
    expect(json).not.toContain("cards");
    expect(json).not.toContain("Cartão de texto");
    expect(publicLessonSchema.shape).not.toHaveProperty("cards");
  });

  it("os cartões da aula vêm do frontmatter, do check ou de lugar nenhum", () => {
    expect(lessonCards(sampleLesson({ cards: sampleCards() }))).toEqual(sampleCards());
    expect(lessonCards(sampleLesson())).toEqual([
      {
        id: "check",
        kind: "texto",
        prompt: "O que torna um consumidor idempotente?",
        rubric: { criteria: ["Aplicar a mesma mensagem duas vezes deixa o sistema no mesmo estado."] },
      },
    ]);
    expect(lessonCards(sampleLesson({ check: undefined }))).toEqual([]);
  });

  it("aula antiga sem cartões continua válida", () => {
    const { id: _id, explanation: _e, example: _x, ...frontmatter } = sampleLesson();
    expect(lessonFrontmatterSchema.safeParse(frontmatter).success).toBe(true);
    expect(lessonSchema.safeParse(sampleLesson()).success).toBe(true);
  });
});

describe("cartões", () => {
  const [selecao, texto] = sampleCards();

  it("seleção exige options e expectedOption dentro delas", () => {
    expect(cardSchema.safeParse(selecao).success).toBe(true);
    const { options: _o, ...semOptions } = selecao!;
    expect(cardSchema.safeParse(semOptions).success).toBe(false);
    expect(cardSchema.safeParse({ ...selecao, rubric: { criteria: ["c"] } }).success).toBe(false);
    expect(cardSchema.safeParse({ ...selecao, rubric: { expectedOption: 4, criteria: ["c"] } }).success).toBe(false);
  });

  it("texto não aceita options nem expectedOption", () => {
    expect(cardSchema.safeParse(texto).success).toBe(true);
    expect(cardSchema.safeParse({ ...texto, options: ["a", "b"] }).success).toBe(false);
    expect(cardSchema.safeParse({ ...texto, rubric: { expectedOption: 1, criteria: ["c"] } }).success).toBe(false);
  });

  it('o id "check" é reservado', () => {
    expect(cardSchema.safeParse({ ...texto, id: "check" }).success).toBe(false);
  });

  it("a lista aceita de 3 a 5 cartões com ids únicos", () => {
    const cards = sampleCards();
    expect(cardsSchema.safeParse(cards).success).toBe(true);
    expect(cardsSchema.safeParse(cards.slice(0, 2)).success).toBe(false);
    expect(cardsSchema.safeParse([...cards, ...cards.map((c) => ({ ...c, id: `${c.id}-b` }))]).success).toBe(false);
    expect(cardsSchema.safeParse([cards[0], cards[0], cards[2]]).success).toBe(false);
  });
});

describe("passos da aula", () => {
  const withSteps = (steps: unknown) => lessonSchema.safeParse({ ...sampleLesson(), steps });
  const firstWith = (change: (step: LessonStep) => unknown) => withSteps([change(sampleSteps()[0]!)]);
  const checkWith = (options: unknown) => firstWith((step) => ({ ...step, check: { ...step.check, options } }));

  it("aceita de 1 a 3 passos com ids únicos", () => {
    const [first, second] = sampleSteps();
    expect(withSteps([first]).success).toBe(true);
    expect(withSteps([first, second, { ...second!, id: "terceiro" }]).success).toBe(true);
    expect(withSteps([]).success).toBe(false);
    expect(withSteps([first, second, { ...second!, id: "c" }, { ...second!, id: "d" }]).success).toBe(false);
    expect(withSteps([first, first]).success).toBe(false);
  });

  it("palpite e checagem têm exatamente 3 opções e uma certa", () => {
    const [first] = sampleSteps();
    const options = first!.check.options;
    expect(checkWith(options.slice(0, 2)).success).toBe(false);
    expect(checkWith(options.map(({ text }) => ({ text, correct: false, repair: "conserto" }))).success).toBe(false);
    expect(checkWith(options.map(({ text }) => ({ text, correct: true }))).success).toBe(false);
    const prediction = first!.prediction!;
    expect(firstWith((step) => ({ ...step, prediction: { ...prediction, options: prediction.options.map(({ text }) => ({ text, correct: false })) } })).success).toBe(false);
  });

  it("toda opção errada da checagem tem conserto, e a certa não tem", () => {
    const options = sampleSteps()[0]!.check.options;
    expect(checkWith(options.map(({ text, correct }) => ({ text, correct }))).success).toBe(false);
    expect(checkWith(options.map((option) => ({ ...option, repair: "conserto" }))).success).toBe(false);
  });

  it("exige o porquê e o segundo caso", () => {
    expect(firstWith(({ check: { why: _why, ...check }, ...step }) => ({ ...step, check })).success).toBe(false);
    expect(firstWith(({ secondCase: _second, ...step }) => step).success).toBe(false);
  });

  it("a aula pública leva os passos inteiros, porque eles não valem nota", () => {
    const lesson = sampleLesson({ steps: sampleSteps() });
    expect(toPublicLesson(lesson).steps).toEqual(lesson.steps);
  });
});

describe("segundo caso do cartão", () => {
  const [selection, text] = sampleCards();

  it("segue o tipo do cartão", () => {
    const textVariant = { prompt: "E num e-mail?", rubric: { criteria: ["Evita envio duplo"] } };
    const selectionVariant = { ...textVariant, options: ["Uma", "Duas"], rubric: { ...textVariant.rubric, expectedOption: 1 } };
    expect(cardSchema.safeParse({ ...text, variant: textVariant }).success).toBe(true);
    expect(cardSchema.safeParse({ ...selection, variant: selectionVariant }).success).toBe(true);
    const wrong = cardSchema.safeParse({ ...text, variant: selectionVariant });
    expect(wrong.error?.issues[0]?.path).toEqual(["variant", "options"]);
    expect(cardSchema.safeParse({ ...selection, variant: textVariant }).success).toBe(false);
    expect(cardSchema.safeParse({ ...selection, variant: { ...selectionVariant, rubric: { ...selectionVariant.rubric, expectedOption: 3 } } }).success).toBe(false);
  });
});

describe("misconceptions na régua", () => {
  const withRubric = (rubric: object, options?: string[], kind = "decidir") => {
    const lesson = sampleLesson();
    return { ...lesson.exercise, kind, options, rubric: { criteria: ["c"], ...rubric } };
  };
  const wrong = (option: number) => ({ option, id: "erro-x", label: "Erro X" });
  const accepts = (exercise: object) => lessonFrontmatterSchema.shape.exercise.safeParse(exercise).success;
  const three = ["a", "b", "c"];

  it("aceita padrão numa opção errada", () => {
    expect(accepts(withRubric({ expectedOption: 1, misconceptions: [wrong(2)] }, three))).toBe(true);
  });

  it("rejeita a opção correta, uma opção inexistente e uma opção repetida", () => {
    expect(accepts(withRubric({ expectedOption: 1, misconceptions: [wrong(1)] }, three))).toBe(false);
    expect(accepts(withRubric({ expectedOption: 1, misconceptions: [wrong(9)] }, three))).toBe(false);
    expect(accepts(withRubric({ expectedOption: 1, misconceptions: [wrong(2), wrong(2)] }, three))).toBe(false);
  });

  it("rejeita sem options", () => {
    expect(accepts(withRubric({ misconceptions: [wrong(1)] }, undefined, "explicar"))).toBe(false);
  });

  it("sem expectedOption qualquer opção existente vale", () => {
    expect(accepts(withRubric({ misconceptions: [wrong(1)] }, three))).toBe(true);
  });

  it("cartão de texto não aceita; o de seleção aceita só opção errada", () => {
    const [selecao, texto] = sampleCards();
    expect(cardSchema.safeParse({ ...texto, rubric: { criteria: ["c"], misconceptions: [wrong(1)] } }).success).toBe(false);
    expect(cardSchema.safeParse({ ...selecao, rubric: { ...selecao!.rubric, misconceptions: [wrong(1)] } }).success).toBe(true);
    expect(cardSchema.safeParse({ ...selecao, rubric: { ...selecao!.rubric, misconceptions: [wrong(2)] } }).success).toBe(false);
  });

  it("aula antiga sem misconceptions continua válida", () => {
    expect(lessonSchema.safeParse(sampleLesson()).success).toBe(true);
  });
});
