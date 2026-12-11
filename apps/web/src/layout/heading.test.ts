import { describe, expect, it } from "vitest";
import { documentTitle, shouldTakeFocus } from "./heading.ts";

describe("documentTitle", () => {
  it("põe a tela antes do nome do app", () => {
    expect(documentTitle("Hoje")).toBe("Hoje · Tino");
    expect(documentTitle("Consistência")).toBe("Consistência · Tino");
  });

  it("sem título fica só Tino", () => {
    expect(documentTitle("")).toBe("Tino");
  });
});

describe("shouldTakeFocus", () => {
  it("sem troca de tela não move o foco", () => {
    expect(shouldTakeFocus(false, "none")).toBe(false);
    expect(shouldTakeFocus(false, "outside")).toBe(false);
  });

  it("depois da troca de tela o h1 pega o foco do link da barra lateral, do h1 anterior ou do vazio", () => {
    expect(shouldTakeFocus(true, "outside")).toBe(true);
    expect(shouldTakeFocus(true, "heading")).toBe(true);
    expect(shouldTakeFocus(true, "none")).toBe(true);
  });

  it("não tira o foco de um campo da tela", () => {
    expect(shouldTakeFocus(true, "inside")).toBe(false);
  });
});
