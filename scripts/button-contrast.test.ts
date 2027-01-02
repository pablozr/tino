import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// Card 365: o kbd dentro do botão principal (Começar, Guardar, Revisão) herda o fundo do botão
// em vez de ganhar uma placa escura. Sem CSS carregado no happy-dom, o contraste é conferido aqui
// pelos tokens e declarações reais de Button.module.css, como o axe confere no navegador.
// Fica em scripts/ porque apps/web não pode importar módulos nativos (regra web-sem-nativos).
const dir = join(import.meta.dirname, "../apps/web/src/ui");
const buttonCss = readFileSync(join(dir, "Button.module.css"), "utf8");
const reviewCss = readFileSync(join(import.meta.dirname, "../apps/web/src/review/ReviewCardView.module.css"), "utf8");
const tokensCss = readFileSync(join(dir, "tokens.css"), "utf8");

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

/** Regra que pode estar em um seletor agrupado por vírgula (o seletor precisa bater inteiro). */
function groupedRule(css: string, selector: string) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = (match[1] ?? "").split(",").map((item) => item.trim().replace(/\s+/g, " "));
    if (selectors.includes(selector)) return declarations(match[2] ?? "");
  }
  throw new Error(`regra não encontrada: ${selector}`);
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

const palette = tokens(/:root\s*\{([^}]*)\}/.exec(tokensCss)?.[1] ?? "");
const base = buttonCss.slice(0, buttonCss.indexOf("@media"));
const primary = rule(base, ".primary");
const hover = rule(base, ".primary:hover");
const kbd = rule(base, ".primary kbd");

test("contraste do kbd no botão principal: usa só tokens do projeto, não escurece o fundo e mantém a forma de tecla", () => {
  assert.match(get(kbd, "color"), /^var\(--[a-z0-9-]+\)$/i);
  assert.match(get(kbd, "background"), /^(transparent|var\(--[a-z0-9-]+\))$/i);
  assert.equal(get(kbd, "border"), "1px solid var(--on-accent)");
  assert.equal(get(primary, "background"), "var(--accent)");
  assert.equal(get(primary, "color"), "var(--on-accent)");
});

test("contraste do kbd no botão principal: texto >=4,5:1 e contorno >=3:1 no normal e no hover", () => {
  const parentBg = color(get(primary, "background"), palette);
  const parentFg = color(get(primary, "color"), palette);
  const kbdColor = get(kbd, "color");
  const kbdFg = kbdColor === "inherit" ? parentFg : color(kbdColor, palette);
  const kbdBackground = kbd.background;
  const kbdBg = kbdBackground ? color(kbdBackground, palette) : { r: 0, g: 0, b: 0, a: 0 };
  const normalBg = composite(kbdBg, parentBg);
  const borderValue = get(kbd, "border");
  const borderColor = /^1px solid (.+)$/.exec(borderValue)?.[1];
  assert.ok(borderColor, `borda inesperada: ${borderValue}`);
  const kbdBorder = color(borderColor, palette);

  const normal = contrast(kbdFg, normalBg);
  const border = contrast(kbdBorder, normalBg);
  assert.ok(normal >= 4.5, `texto normal: ${normal}:1`);
  assert.ok(border >= 3, `contorno normal: ${border}:1`);

  const factor = Number(/brightness\(([\d.]+)\)/.exec(get(hover, "filter"))?.[1] ?? 1);
  assert.ok(factor > 1);
  const hoverBg = brightness(normalBg, factor);
  const hoverContrast = contrast(brightness(kbdFg, factor), hoverBg);
  const hoverBorder = contrast(brightness(kbdBorder, factor), hoverBg);
  assert.ok(hoverContrast >= 4.5, `texto hover: ${hoverContrast}:1`);
  assert.ok(hoverBorder >= 3, `contorno hover: ${hoverBorder}:1`);
});

test("contraste do kbd no botão principal: no alto contraste do Windows mantém as cores do sistema", () => {
  const forcedTokens = mediaBlock(tokensCss, "@media (forced-colors: active)");
  assert.match(forcedTokens, /--accent\s*:\s*Highlight;/);
  assert.match(forcedTokens, /--on-accent\s*:\s*HighlightText;/);

  const forcedButton = mediaBlock(buttonCss, "@media (forced-colors: active)");
  const forcedKbd = rule(forcedButton, ".primary kbd");
  assert.equal(get(forcedKbd, "background"), "transparent");
  assert.equal(get(forcedKbd, "border"), "1px solid HighlightText");
});

test("botão bloqueado: nenhuma variante parece ativa, e o rótulo continua legível nos dois temas", () => {
  const light = new Map([...palette, ...tokens(/:root\[data-theme="light"\]\s*\{([^}]*)\}/.exec(tokensCss)?.[1] ?? "")]);
  for (const [theme, colors] of [["escuro", palette], ["claro", light]] as const) {
    for (const variant of [".ghost", ".outline", ".primary"]) {
      const normal = { ...rule(base, ".button"), ...(variant === ".ghost" ? {} : rule(base, variant)) };
      for (const state of [":disabled", '[aria-disabled="true"]']) {
        const blocked = { ...normal, ...groupedRule(base, `.button${state}`), ...groupedRule(base, `${variant}${state}`) };
        assert.notEqual(get(blocked, "color"), get(normal, "color"), `${variant}${state} tem a cor do botão ativo`);
        for (const page of ["--bg", "--inset", "--card", "--pop"]) {
          const under = color(`var(${page})`, colors);
          const ratio = contrast(color(get(blocked, "color"), colors), composite(color(get(blocked, "background"), colors), under));
          assert.ok(ratio >= 4.5, `${variant}${state}, tema ${theme}, sobre ${page}: ${ratio}:1`);
        }
      }
    }
  }
  // Mesma especificidade: só vence o :hover da variante quem vem depois dele.
  assert.ok(base.indexOf(`.button[aria-disabled="true"]`) > base.indexOf(".primary:hover {"));
});

test("botão com aria-disabled true tem estilo de pendente em alto contraste (card 400)", () => {
  const forcedButton = mediaBlock(buttonCss, "@media (forced-colors: active)");
  const outsideButton = buttonCss.replace(forcedButton, "");
  assert.equal(get(groupedRule(outsideButton, '.button[aria-disabled="true"]'), "cursor"), "default");
  assert.equal(get(groupedRule(outsideButton, '.primary[aria-disabled="true"]'), "filter"), "none");
  assert.equal(get(groupedRule(outsideButton, '.primary[aria-disabled="true"]:hover'), "filter"), "none");

  const pending = groupedRule(forcedButton, '.button[aria-disabled="true"]');
  assert.equal(get(pending, "border-color"), "GrayText");
  assert.equal(get(pending, "color"), "GrayText");

  for (const variant of [".ghost", ".outline"]) {
    const hover = groupedRule(forcedButton, `${variant}[aria-disabled="true"]:hover`);
    assert.equal(get(hover, "background"), "Canvas");
    assert.equal(get(hover, "color"), "GrayText");
  }

  const primary = groupedRule(forcedButton, '.primary[aria-disabled="true"]');
  assert.equal(get(primary, "border-color"), "GrayText");
  assert.equal(get(primary, "background"), "Canvas");
  assert.equal(get(primary, "color"), "GrayText");
  assert.equal(get(groupedRule(forcedButton, '.primary[aria-disabled="true"] kbd'), "border-color"), "GrayText");
});

test("opção de revisão com aria-disabled true parece pendente em alto contraste (card 400)", () => {
  const baseReview = reviewCss.slice(0, reviewCss.indexOf("@media"));
  assert.equal(get(groupedRule(baseReview, '.option[aria-disabled="true"]'), "cursor"), "default");

  const forcedReview = mediaBlock(reviewCss, "@media (forced-colors: active)");
  const pending = groupedRule(forcedReview, '.option[aria-disabled="true"]');
  assert.equal(get(pending, "border-color"), "GrayText");
  assert.equal(get(pending, "color"), "GrayText");
  const hover = groupedRule(forcedReview, '.option[aria-disabled="true"]:hover');
  assert.equal(get(hover, "background"), "Canvas");
  assert.equal(get(hover, "color"), "GrayText");
});
