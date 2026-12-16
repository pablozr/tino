import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Card 365: o kbd dentro do botão principal (Começar, Guardar, Revisão) herda o fundo do botão
// em vez de ganhar uma placa escura. Sem CSS carregado no happy-dom, o contraste é conferido aqui
// pelos tokens e declarações reais de Button.module.css, como o axe confere no navegador.
const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
const buttonCss = read("./Button.module.css");
const tokensCss = read("./tokens.css");

type Rgba = { r: number; g: number; b: number; a: number };

function declarations(block: string) {
  const out: Record<string, string> = {};
  for (const part of block.split(";")) {
    const text = part.trim();
    if (!text) continue;
    const at = text.indexOf(":");
    out[text.slice(0, at).trim()] = text.slice(at + 1).trim();
  }
  return out;
}

function rule(css: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  const block = match?.[1];
  if (block === undefined) throw new Error(`regra não encontrada: ${selector}`);
  return declarations(block);
}

function get(declarations: Record<string, string>, name: string) {
  const value = declarations[name];
  if (value === undefined) throw new Error(`propriedade ausente: ${name}`);
  return value;
}

function tokens(block: string) {
  const out = new Map<string, string>();
  for (const match of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const name = match[1];
    const value = match[2];
    if (name && value) out.set(name, value.trim());
  }
  return out;
}

function color(value: string, palette: Map<string, string>): Rgba {
  const trimmed = value.trim();
  const variable = /^var\(--([a-z0-9-]+)\)$/i.exec(trimmed);
  const variableName = variable?.[1];
  if (variableName) {
    const token = palette.get(variableName);
    if (!token) throw new Error(`token ausente: ${trimmed}`);
    return color(token, palette);
  }
  if (trimmed === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const hex = /^#([0-9a-f]{6})$/i.exec(trimmed);
  const hexDigits = hex?.[1];
  if (hexDigits) {
    const n = Number.parseInt(hexDigits, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgba = /^rgba?\(([^)]+)\)$/i.exec(trimmed);
  const rgbaBody = rgba?.[1];
  if (rgbaBody) {
    const p = rgbaBody.split(/[,\s/]+/).filter(Boolean).map(Number);
    const [r = 0, g = 0, b = 0, a = 1] = p;
    return { r, g, b, a: p.length > 3 ? a : 1 };
  }
  throw new Error(`cor não suportada no teste: ${trimmed}`);
}

function composite(top: Rgba, bottom: Rgba): Rgba {
  return {
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  };
}

function brightness(c: Rgba, factor: number): Rgba {
  return { r: Math.min(255, c.r * factor), g: Math.min(255, c.g * factor), b: Math.min(255, c.b * factor), a: 1 };
}

function luminance(c: Rgba) {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

function contrast(a: Rgba, b: Rgba) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mediaBlock(css: string, marker: string) {
  const start = css.indexOf(marker);
  if (start < 0) throw new Error(`bloco não encontrado: ${marker}`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`bloco sem fechamento: ${marker}`);
}

describe("contraste do kbd dentro do botão principal (card 365)", () => {
  const palette = tokens(/:root\s*\{([^}]*)\}/.exec(tokensCss)?.[1] ?? "");
  const base = buttonCss.slice(0, buttonCss.indexOf("@media"));
  const primary = rule(base, ".primary");
  const hover = rule(base, ".primary:hover");
  const kbd = rule(base, ".primary kbd");

  it("o kbd usa só tokens do projeto e não escurece o fundo do botão", () => {
    expect(get(kbd, "color")).toMatch(/^var\(--[a-z0-9-]+\)$/i);
    expect(get(kbd, "background")).toMatch(/^(transparent|var\(--[a-z0-9-]+\))$/i);
    expect(get(primary, "background")).toBe("var(--accent)");
    expect(get(primary, "color")).toBe("var(--on-accent)");
  });

  it("fica em pelo menos 4,5:1 no estado normal e no hover", () => {
    const parentBg = color(get(primary, "background"), palette);
    const parentFg = color(get(primary, "color"), palette);
    const kbdColor = get(kbd, "color");
    const kbdFg = kbdColor === "inherit" ? parentFg : color(kbdColor, palette);
    const kbdBackground = kbd.background;
    const kbdBg = kbdBackground ? color(kbdBackground, palette) : { r: 0, g: 0, b: 0, a: 0 };
    const normalBg = composite(kbdBg, parentBg);

    expect(contrast(kbdFg, normalBg)).toBeGreaterThanOrEqual(4.5);

    const factor = Number(/brightness\(([\d.]+)\)/.exec(get(hover, "filter"))?.[1] ?? 1);
    expect(factor).toBeGreaterThan(1);
    expect(contrast(brightness(kbdFg, factor), brightness(normalBg, factor))).toBeGreaterThanOrEqual(4.5);
  });

  it("no alto contraste do Windows mantém as cores do sistema", () => {
    const forcedTokens = mediaBlock(tokensCss, "@media (forced-colors: active)");
    expect(forcedTokens).toMatch(/--accent\s*:\s*Highlight;/);
    expect(forcedTokens).toMatch(/--on-accent\s*:\s*HighlightText;/);

    const forcedButton = mediaBlock(buttonCss, "@media (forced-colors: active)");
    const forcedKbd = rule(forcedButton, ".primary kbd");
    expect(get(forcedKbd, "background")).toBe("transparent");
    expect(get(forcedKbd, "border")).toBe("1px solid HighlightText");
  });
});
