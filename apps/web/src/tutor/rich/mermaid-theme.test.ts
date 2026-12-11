import { describe, expect, it } from "vitest";
import { baseThemeVariables, forcedThemeVariables, rgbToHex } from "./mermaid-theme.ts";

describe("rgbToHex", () => {
  it("converte rgb e rgba do getComputedStyle", () => {
    expect(rgbToHex("rgb(0, 0, 0)")).toBe("#000000");
    expect(rgbToHex("rgb(255, 255, 255)")).toBe("#ffffff");
    expect(rgbToHex("rgba(26, 235, 255, 1)")).toBe("#1aebff");
    expect(rgbToHex("rgb(26 235 255)")).toBe("#1aebff");
  });

  it("devolve null para o que não é rgb", () => {
    expect(rgbToHex("Canvas")).toBeNull();
    expect(rgbToHex("")).toBeNull();
    expect(rgbToHex("rgb(300, 0, 0)")).toBeNull();
  });
});

describe("forcedThemeVariables", () => {
  const escuro = forcedThemeVariables({ canvas: "#000000", text: "#ffffff" });
  const claro = forcedThemeVariables({ canvas: "#ffffff", text: "#000000" });

  it("usa só as duas cores da paleta", () => {
    for (const theme of [escuro, claro]) {
      const colors = new Set(Object.values(theme).filter((value) => typeof value === "string"));
      expect(colors.size).toBe(2);
    }
  });

  it("preenche com o fundo e escreve com o texto do sistema", () => {
    expect(escuro).toMatchObject({ background: "#000000", primaryColor: "#000000", primaryTextColor: "#ffffff", lineColor: "#ffffff", nodeBorder: "#ffffff" });
    expect(claro).toMatchObject({ background: "#ffffff", primaryColor: "#ffffff", primaryTextColor: "#000000", lineColor: "#000000", nodeBorder: "#000000" });
  });

  it("liga darkMode só com fundo escuro", () => {
    expect(escuro.darkMode).toBe(true);
    expect(claro.darkMode).toBe(false);
    expect(forcedThemeVariables({ canvas: "#202020", text: "#ffff00" }).darkMode).toBe(true);
  });

  it("cobre todas as cores do tema normal", () => {
    for (const key of Object.keys(baseThemeVariables)) expect(escuro).toHaveProperty(key);
  });
});
