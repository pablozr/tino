import type { Lesson } from "@tino/core";
import { describe, expect, it } from "vitest";
import { sampleLesson } from "../../testing/tool-test-data.ts";
import { spreadAnswerPositions } from "./option-position.ts";

const options = ["Apaga a fila", "Guarda a mensagem", "Reenvia sem limite"];
const MISTAKES = { 1: "supõe que a fila se esvazia", 3: "ignora a repetição" } as const;

const lessonWith = (explanation: string): Lesson => ({
  ...sampleLesson(),
  cards: undefined,
  exercise: {
    kind: "decidir",
    prompt: "O que o servidor faz?",
    options,
    answerLabel: "Por quê?",
    rubric: {
      expectedOption: 2,
      criteria: ["Escolhe a opção 2", "Explica o papel do disco"],
      explanation,
      misconceptions: [
        { option: 1, id: "fila-vazia", label: `A opção 1 ${MISTAKES[1]}` },
        { option: 3, id: "sem-limite", label: `A opção 3 ${MISTAKES[3]}` },
      ],
    },
  },
});
const seeds = Array.from({ length: 30 }, (_, i) => `curso/${i}`);

describe("spreadAnswerPositions", () => {
  it("muda o lugar da certa e leva junto toda referência a ela e às erradas", () => {
    const places = new Set<number>();
    for (const seed of seeds) {
      const { exercise } = spreadAnswerPositions(lessonWith("A opção 2 grava antes. As opções 1 e 3 perdem a mensagem."), seed);
      const at = (text: string) => exercise.options!.indexOf(text) + 1;
      const [first, right, third] = options.map(at);
      places.add(right!);
      expect([...exercise.options!].toSorted()).toEqual([...options].toSorted());
      expect(exercise.rubric.expectedOption).toBe(right);
      expect(exercise.rubric.criteria).toEqual([`Escolhe a opção ${right}`, "Explica o papel do disco"]);
      expect(exercise.rubric.explanation).toBe(`A opção ${right} grava antes. As opções ${first} e ${third} perdem a mensagem.`);
      expect(exercise.rubric.misconceptions).toHaveLength(2);
      expect(exercise.rubric.misconceptions).toContainEqual({ option: first, id: "fila-vazia", label: `A opção ${first} ${MISTAKES[1]}` });
      expect(exercise.rubric.misconceptions).toContainEqual({ option: third, id: "sem-limite", label: `A opção ${third} ${MISTAKES[3]}` });
    }
    expect([...places].toSorted()).toEqual([1, 2, 3]);
  });

  it("dá sempre a mesma ordem para a mesma aula", () => {
    const lesson = lessonWith("A opção 2 grava antes.");
    expect(spreadAnswerPositions(lesson, "curso/01")).toEqual(spreadAnswerPositions(lesson, "curso/01"));
  });

  it.each([
    "A opção 2 grava antes, e a 1 apaga tudo.",
    "O plano 3 repete sem parar.",
    "As erradas (1 e 3) perdem a mensagem.",
    "A primeira apaga a fila.",
    "A opção 4 não existe.",
  ])("deixa a ordem escrita quando não dá para renumerar com segurança: %s", (explanation) => {
    const lesson = lessonWith(explanation);
    for (const seed of seeds) expect(spreadAnswerPositions(lesson, seed)).toEqual(lesson);
  });

  it("número que não é de opção não impede a mudança nem muda", () => {
    const moved = seeds.map((seed) => spreadAnswerPositions(lessonWith("Com 3 servidores e 5% de falha, a opção 2 ainda grava."), seed).exercise);
    expect(moved.some(({ rubric }) => rubric.expectedOption !== 2)).toBe(true);
    for (const { rubric } of moved) expect(rubric.explanation).toBe(`Com 3 servidores e 5% de falha, a opção ${rubric.expectedOption} ainda grava.`);
  });
});
