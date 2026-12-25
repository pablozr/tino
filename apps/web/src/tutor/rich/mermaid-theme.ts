/** Tema do mermaid. O desenho vira `<img>`, que não segue o alto contraste: no modo forçado as cores vêm da paleta lida da página. */
type MermaidTheme = Record<string, string | boolean>;

/** Paleta do alto contraste do sistema, já em hex: fundo (`Canvas`) e texto (`CanvasText`). */
type ForcedPalette = { canvas: string; text: string };

export const baseThemeVariables: MermaidTheme = {
  darkMode: true,
  background: "#24201D",
  primaryColor: "#38271D",
  primaryTextColor: "#F4EEE6",
  primaryBorderColor: "#E0925F",
  lineColor: "#A99D90",
  secondaryColor: "#2F2A26",
  tertiaryColor: "#1A1715",
  textColor: "#D6CCC0",
};

export const lightThemeVariables: MermaidTheme = {
  darkMode: false,
  background: "#F1EFEC",
  primaryColor: "#F6E3D8",
  primaryTextColor: "#1D1714",
  primaryBorderColor: "#B2542B",
  lineColor: "#62584F",
  secondaryColor: "#E6E3DF",
  tertiaryColor: "#FBFAF9",
  textColor: "#3F3732",
};

/** Duas cores para tudo: fundo do sistema nos preenchimentos, texto do sistema em letras, bordas e linhas. */
export function forcedThemeVariables({ canvas, text }: ForcedPalette): MermaidTheme {
  const fill = [
    "background",
    "primaryColor",
    "secondaryColor",
    "tertiaryColor",
    "mainBkg",
    "clusterBkg",
    "edgeLabelBackground",
    "actorBkg",
    "labelBoxBkgColor",
    "noteBkgColor",
    "activationBkgColor",
    "sequenceNumberColor",
  ];
  const ink = [
    "primaryTextColor",
    "primaryBorderColor",
    "secondaryBorderColor",
    "tertiaryBorderColor",
    "secondaryTextColor",
    "tertiaryTextColor",
    "lineColor",
    "textColor",
    "nodeBorder",
    "clusterBorder",
    "titleColor",
    "actorBorder",
    "actorTextColor",
    "actorLineColor",
    "signalColor",
    "signalTextColor",
    "labelBoxBorderColor",
    "labelTextColor",
    "loopTextColor",
    "noteBorderColor",
    "noteTextColor",
    "activationBorderColor",
  ];
  return {
    darkMode: isDark(canvas),
    ...Object.fromEntries(fill.map((key) => [key, canvas])),
    ...Object.fromEntries(ink.map((key) => [key, text])),
  };
}

/** `rgb(1, 2, 3)` ou `rgba(...)` do getComputedStyle em `#010203`; null quando não reconhece. */
export function rgbToHex(color: string): string | null {
  const match = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/.exec(color.trim());
  if (!match) return null;
  const channels = match.slice(1, 4).map(Number);
  if (channels.some((n) => n > 255)) return null;
  return `#${channels.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function isDark(hex: string): boolean {
  const [r = 0, g = 0, b = 0] = (hex.slice(1).match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}
