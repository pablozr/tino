import { describe, expect, it } from "vitest";
import { checkOption } from "../assessment/assessment.rules.ts";
import { optionOrder } from "./option-order.rules.ts";

const rubric = { expectedOption: 1, criteria: ["Liga a chave ao efeito"] };
const item = { prompt: "O que evita a cobrança dupla?", options: ["Uma chave", "Um lock", "Nada", "Um log"], rubric };
const original = [1, 2, 3, 4];
// Com 40 sementes, um texto sem citação de ordem sai da ordem original em alguma delas.
const seeds = Array.from({ length: 40 }, (_, day) => `2026-12-${day}/sd/03-filas#c1`);
const shuffles = (changed: object) => seeds.some((seed) => optionOrder({ ...item, ...changed }, seed).join() !== original.join());

describe("optionOrder", () => {
  it("a mesma semente dá sempre a mesma ordem, e dias diferentes podem mudar", () => {
    for (const seed of seeds) expect(optionOrder(item, seed)).toEqual(optionOrder(item, seed));
    expect(new Set(seeds.map((seed) => optionOrder(item, seed).join())).size).toBeGreaterThan(5);
  });

  it("para qualquer ordem exibida, a correção é igual à da ordem original", () => {
    for (const count of [2, 3, 4, 5, 6]) {
      const options = Array.from({ length: count }, (_, i) => `texto ${"abcdef"[i]}`);
      for (const seed of seeds) {
        const order = optionOrder({ ...item, options }, seed);
        expect([...order].sort()).toEqual(options.map((_, i) => i + 1));
        for (let expected = 1; expected <= count; expected++) {
          const shown = order.map((number) => options[number - 1]);
          const verdicts = new Map(shown.map((label, position) => [label, checkOption(order[position]!, expected).correct]));
          options.forEach((label, i) => expect(verdicts.get(label)).toBe(checkOption(i + 1, expected).correct));
        }
      }
    }
  });

  it("a certa não fica presa na primeira posição", () => {
    const first = seeds.filter((seed) => optionOrder(item, seed)[0] === 1).length;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(25);
  });

  it.each([
    "A opção 2 perde mensagens.",
    "As opções 1 e 3 falham.",
    "A alternativa B ignora a repetição.",
    "A opção (c) é cara.",
    "Quem marcou a letra D confundiu os dois.",
    "A primeira está errada porque repete.",
    "Só a última resolve.",
    "As duas primeiras falham.",
    "A 2ª opção repete o efeito.",
    "Primeira opção: cara demais.",
    "O segundo item repete.",
    "A 3 está errada.",
    "A opção anterior falha.",
    "Option 2 loses messages.",
    "Options A and B both fail.",
    "The first one is wrong.",
    "The last option is right.",
    "The 2nd choice repeats the effect.",
    "The option above fails.",
  ])("texto que cita a ordem mantém a original, esteja onde estiver: %s", (text) => {
    for (const changed of [
      { prompt: text },
      { context: text },
      { answerLabel: text },
      { options: [text, "b", "c", "d"] },
      { rubric: { ...rubric, explanation: text } },
      { rubric: { ...rubric, criteria: ["ok", text] } },
      { rubric: { ...rubric, misconceptions: [{ option: 2, id: "x-y", label: text }] } },
    ]) expect(shuffles(changed)).toBe(false);
  });

  it.each(["Todas as anteriores", "Nenhuma das anteriores", "Nenhuma delas", "Ambas", "As duas estão certas", "All of the above", "None of these", "Both", "a) Um log", "4. Um log", "(D) Um log"])(
    "opção que só faz sentido no lugar dela mantém a original: %s",
    (label) => expect(shuffles({ options: ["Uma chave", "Um lock", "Nada", label] })).toBe(false),
  );

  it.each([
    "Escolha a opção e explique o porquê.",
    "Escolha a opção a seguir.",
    "Veja o código abaixo.",
    "O primeiro passo grava a chave.",
    "Pick an option and explain.",
    "A resposta 200 chega duas vezes.",
    "São 2 réplicas de 3.",
    "Todas as réplicas recebem a escrita.",
  ])("texto comum não impede o embaralhamento: %s", (text) => {
    expect(shuffles({ prompt: text, rubric: { ...rubric, explanation: text } })).toBe(true);
  });
});
