import { describe, expect, it } from "vitest";
import { unsupportedNumbers } from "./page-numbers.ts";

describe("unsupportedNumbers", () => {
  it.each([
    ["49 mil pessoas", "from 49,000+ developers"],
    ["49.000 pessoas", "49k developers"],
    ["1,5 milhão de vagas", "1.5 million jobs"],
    ["taxa de 2,76%", "a 2.76% rate"],
    ["queda de 64%", "−64% decline"],
    ["volume 35, de 2026", "Volume 35"],
    ["seções 1 a 3, em 2025", "sem números"],
  ])("aceita %s", (text, page) => {
    expect(unsupportedNumbers(text, [page])).toEqual([]);
  });

  it("aponta o número que a página não traz", () => {
    expect(unsupportedNumbers("Das 11 vagas, 31% pedem e 5% pagam", ["20 vagas", "29%"])).toEqual(["11", "31%", "5%"]);
    expect(unsupportedNumbers("49 mil", ["49 pessoas"])).toEqual(["49"]);
  });

  it("nos argumentos confere só porcentagem", () => {
    expect(unsupportedNumbers("Em 90 minutos, 31% usam", [], "percent")).toEqual(["31%"]);
  });
});
