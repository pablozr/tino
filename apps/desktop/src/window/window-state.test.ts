import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, it } from "vitest";
import { readWindowState, saveWindowState } from "./window-state";

const dir = mkdtempSync(join(tmpdir(), "tino-window-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const primary = { x: 0, y: 40, width: 1920, height: 1040 };
const secondary = { x: -1600, y: 0, width: 1600, height: 900 };
const normal = { x: -1500, y: 50, width: 1200, height: 800 };

it("restaura a posição negativa e o tamanho normal mesmo após maximizar", () => {
  const file = join(dir, "saved.json");
  saveWindowState(file, normal, true);
  expect(readWindowState(file, [primary, secondary], primary)).toEqual({
    maximized: true, bounds: { ...normal, minWidth: 1024, minHeight: 700 },
  });
});

it("centraliza na área útil principal se o monitor sumiu", () => {
  const file = join(dir, "missing.json");
  saveWindowState(file, normal, false);
  expect(readWindowState(file, [primary], primary)).toMatchObject({
    maximized: false, bounds: { x: 360, y: 160, width: 1200, height: 800 },
  });
});

it("usa a tela do centro da janela mesmo com um pixel na tela vizinha", () => {
  const file = join(dir, "edge.json");
  const left = { x: 0, y: 0, width: 1920, height: 1080 };
  const right = { ...left, x: 1920 };
  saveWindowState(file, { ...normal, x: 1919 }, false);
  for (const areas of [[left, right], [right, left]]) {
    expect(readWindowState(file, areas, left).bounds).toMatchObject({ ...normal, x: 1920 });
  }
  expect(readWindowState(file, [left], left).bounds).toMatchObject({ ...normal, x: 360, y: 140 });
});

it("respeita o mínimo e traz a janela de volta para dentro da tela", () => {
  const file = join(dir, "small.json");
  saveWindowState(file, { x: 1500, y: 750, width: 800, height: 600 }, false);
  expect(readWindowState(file, [primary], primary).bounds).toMatchObject({
    x: 896, y: 380, width: 1024, height: 700,
  });
  saveWindowState(file, { x: 1800, y: 900, width: 800, height: 600 }, false);
  expect(readWindowState(file, [primary], primary).bounds).toMatchObject({
    x: 448, y: 210, width: 1024, height: 700,
  });
});

it("cabe na área útil menor que o mínimo, como em 150% de escala", () => {
  const scaled = { x: 0, y: 0, width: 1280, height: 688 };
  const narrow = { x: 0, y: 0, width: 911, height: 472 };
  for (const area of [scaled, narrow]) {
    const { bounds } = readWindowState(join(dir, "scaled.json"), [area], area);
    expect(bounds).toMatchObject({ ...area, minWidth: Math.min(1024, area.width), minHeight: area.height });
  }
});

it("abre com os padrões se faltar o arquivo ou os dados forem inválidos", () => {
  const file = join(dir, "invalid.json");
  const defaults = readWindowState(file, [primary], primary);
  expect(defaults).toMatchObject({ maximized: false, bounds: { x: 320, y: 160, width: 1280, height: 800 } });
  for (const text of ["{", JSON.stringify({ ...normal, maximized: "true" })]) {
    writeFileSync(file, text);
    expect(readWindowState(file, [primary], primary)).toEqual(defaults);
  }
  expect(() => saveWindowState(dir, normal, true)).not.toThrow();
});
