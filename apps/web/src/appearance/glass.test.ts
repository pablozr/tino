import { expect, it } from "vitest";
import { edgeAt, tintAlpha } from "./glass.ts";
import { lanternStates } from "./lanterns.ts";

it("põe mais tinta quanto pior o fundo para o texto, sem nunca sair dos limites", () => {
  const flat = (value: number) => Array.from({ length: 100 }, () => value);
  expect(tintAlpha(flat(0), false, 0)).toBe(0.28);
  expect(tintAlpha(flat(255), true, 0)).toBe(0.5);
  expect(tintAlpha(flat(255), false, 0)).toBeGreaterThan(0.8);
  expect(tintAlpha(flat(0), true, 0)).toBeGreaterThan(0.8);
  expect(tintAlpha(flat(255), false, 0.5)).toBe(0.94);
});

it("decide pela parte ruim do fundo, não pela média", () => {
  const half = [...Array.from({ length: 50 }, () => 0), ...Array.from({ length: 50 }, () => 255)];
  expect(tintAlpha(half, false, 0)).toBe(tintAlpha([255], false, 0));
  expect(tintAlpha(half, true, 0)).toBe(tintAlpha([0], true, 0));
});

it("mede a distância até a borda, também na curva do canto", () => {
  expect(edgeAt(5, 50, 200, 100, 20)).toEqual({ distance: 5, normalX: -1, normalY: 0 });
  expect(edgeAt(100, 97, 200, 100, 20)).toEqual({ distance: 3, normalX: 0, normalY: 1 });
  expect(edgeAt(0, 0, 200, 100, 20).distance).toBeLessThan(0);
});

it("acende uma lanterna por aula concluída e mantém a proporção em estudos longos", () => {
  expect(lanternStates(3, 5)).toEqual([true, true, true, false, false]);
  expect(lanternStates(0, 0)).toEqual([]);
  expect(lanternStates(1, 40).filter(Boolean)).toHaveLength(1);
  expect(lanternStates(39, 40).filter(Boolean)).toHaveLength(6);
  expect(lanternStates(40, 40).filter(Boolean)).toHaveLength(7);
});
