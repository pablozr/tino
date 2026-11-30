import { describe, expect, it } from "vitest";
import { lessonCards, lessonRefKey, revealRubric, toPublicLesson } from "./lesson.rules.ts";
import { cardSchema, cardsSchema, lessonFrontmatterSchema, lessonSchema, publicLessonSchema } from "./lesson.schema.ts";
import { sampleCards, sampleLesson } from "./lesson.test-data.ts";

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
