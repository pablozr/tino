import { describe, expect, it } from "vitest";
import { cloths, coverDesign, titleSize } from "./cover-design.ts";
import { motifs } from "./motifs.ts";

function luminance(hex: string) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("capa do estudo", () => {
  it("é sempre a mesma para o mesmo estudo", () => {
    expect(coverDesign("violao", "Violão")).toEqual(coverDesign("violao", "Violão"));
  });

  it("escolhe a estampa pelo assunto do título, com ou sem acento, em português e inglês", () => {
    expect(coverDesign("a", "Sistemas distribuídos").motif).toBe("network");
    expect(coverDesign("a", "História de Roma").motif).toBe("arches");
    expect(coverDesign("a", "Business English").motif).toBe("quotes");
    expect(coverDesign("a", "Cálculo I").motif).toBe("cubes");
    expect(coverDesign("a", "Machine learning").motif).toBe("ridges");
  });

  it("assunto desconhecido não ganha estampa com significado", () => {
    for (let i = 0; i < 60; i++) expect(["orbits", "quotes", "network"]).not.toContain(coverDesign(`x${i}`, "Marcenaria").motif);
  });

  it("todo motivo desenha só números válidos", () => {
    for (const draw of Object.values(motifs)) {
      const stamp = draw(() => 0.5);
      expect(stamp.line).not.toMatch(/NaN|Infinity|undefined/);
      expect(stamp.fill + stamp.accent).not.toMatch(/NaN|Infinity|undefined/);
    }
  });

  it("título com contraste de texto em todos os tecidos", () => {
    for (const { cloth, foil } of cloths) {
      const [a, b] = [luminance(cloth), luminance(foil)].sort((x, y) => y - x) as [number, number];
      expect((a + 0.05) / (b + 0.05), cloth).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("palavra longa encolhe o título em vez de partir", () => {
    expect(titleSize("Git", "plate")).toBe(14);
    expect(titleSize("Sistemas distribuídos", "plate")).toBeLessThan(9);
  });

  it.each(["Comunicação", "Programação", "Matemática", "Economia comportamental"])("%s cabe inteira na largura da Georgia em negrito", (title) => {
    const longest = Math.max(...title.split(" ").map((word) => word.length));
    expect(titleSize(title, "band") * 0.64 * longest).toBeLessThanOrEqual(76);
  });
});
