import { describe, expect, it } from "vitest";
import { diagramAlt, mermaidText, svgText } from "./diagram-label.ts";

describe("mermaidText", () => {
  it("junta accTitle e accDescr", () => {
    const source = "flowchart LR\n  accTitle: Fluxo da escrita\n  accDescr: O líder grava e copia para as réplicas.\n  A --> B";
    expect(mermaidText(source)).toBe("Fluxo da escrita. O líder grava e copia para as réplicas.");
  });

  it("lê accDescr em bloco de várias linhas", () => {
    const source = "flowchart LR\n  accDescr {\n    Primeiro o líder,\n    depois as réplicas.\n  }\n  A --> B";
    expect(mermaidText(source)).toBe("Primeiro o líder, depois as réplicas.");
  });

  it("usa o title do frontmatter, da linha ou do pie", () => {
    expect(mermaidText('---\ntitle: "Falha do líder"\n---\nflowchart LR\n  A --> B')).toBe("Falha do líder");
    expect(mermaidText("sequenceDiagram\n  title Eleição\n  A->>B: voto")).toBe("Eleição");
    expect(mermaidText('pie title Escritas por zona\n  "A" : 3')).toBe("Escritas por zona");
  });

  it("sem título nem descrição, não inventa", () => {
    expect(mermaidText("flowchart LR\n  A[título] --> B")).toBeUndefined();
  });
});

describe("svgText", () => {
  it("junta title e desc do começo do svg, sem as entidades", () => {
    const svg = '<svg viewBox="0 0 4 4"><title>Líder e réplicas</title><desc>O líder &amp; duas réplicas.</desc><rect/></svg>';
    expect(svgText(svg)).toBe("Líder e réplicas. O líder & duas réplicas.");
  });

  it("prefere o aria-label da raiz", () => {
    expect(svgText('<svg aria-label="Topologia" viewBox="0 0 4 4"><title>outro</title></svg>')).toBe("Topologia");
  });

  it("ignora title de uma forma lá dentro, que é só dica", () => {
    expect(svgText('<svg viewBox="0 0 4 4"><rect><title>dica</title></rect></svg>')).toBeUndefined();
  });
});

describe("diagramAlt", () => {
  it("põe o tipo na frente, ou fica só o tipo", () => {
    expect(diagramAlt("Diagrama", "Eleição")).toBe("Diagrama: Eleição");
    expect(diagramAlt("Ilustração", undefined)).toBe("Ilustração");
    expect(diagramAlt("Diagram", "Election")).toBe("Diagram: Election");
    expect(diagramAlt("Illustration", undefined)).toBe("Illustration");
  });
});
