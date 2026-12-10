import { describe, expect, it } from "vitest";
import { icons } from "./icons.data.ts";

describe("ícones", () => {
  // O SVG entra por innerHTML. A CSP do servidor (style-src 'self') descarta atributo style vindo de HTML,
  // e o ícone perde a cor. A cor tem de ir por fill e stroke.
  it.each(Object.entries(icons))("%s não usa o atributo style", (_name, markup) => {
    expect(markup).not.toMatch(/\sstyle\s*=/i);
  });

  it("o logo pinta o fundo com a cor de destaque por atributo", () => {
    expect(icons.logo).toContain('fill="var(--accent)"');
  });
});
