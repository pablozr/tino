import { describe, expect, it } from "vitest";
import { radioStep, radioTabIndex } from "./radioGroup.ts";

describe("radioStep", () => {
  it("seta para baixo e para a direita avançam e voltam ao começo", () => {
    expect(radioStep("ArrowDown", 1, 3)).toBe(2);
    expect(radioStep("ArrowRight", 3, 3)).toBe(1);
  });

  it("seta para cima e para a esquerda recuam e vão ao fim", () => {
    expect(radioStep("ArrowUp", 2, 3)).toBe(1);
    expect(radioStep("ArrowLeft", 1, 3)).toBe(3);
  });

  it("sem nenhuma marcada, a seta para baixo marca a primeira e a para cima, a última", () => {
    expect(radioStep("ArrowDown", undefined, 3)).toBe(1);
    expect(radioStep("ArrowUp", undefined, 3)).toBe(3);
  });

  it("Home e End vão às pontas; outras teclas não mexem", () => {
    expect(radioStep("Home", 2, 3)).toBe(1);
    expect(radioStep("End", 1, 3)).toBe(3);
    expect(radioStep("Tab", 1, 3)).toBeNull();
    expect(radioStep("2", 1, 3)).toBeNull();
  });

  it("grupo vazio não mexe", () => {
    expect(radioStep("ArrowDown", undefined, 0)).toBeNull();
  });
});

describe("radioTabIndex", () => {
  it("só a marcada fica no Tab", () => {
    expect([1, 2, 3].map((n) => radioTabIndex(n, 2))).toEqual([-1, 0, -1]);
  });

  it("sem marcada, fica a primeira", () => {
    expect([1, 2, 3].map((n) => radioTabIndex(n, undefined))).toEqual([0, -1, -1]);
  });
});
