import { describe, expect, it } from "vitest";
import { listH3, splitH2Sections } from "./markdown-sections.rules.ts";

describe("seções de markdown", () => {
  it("divide por ## e ignora ## dentro de bloco de código", () => {
    const body = "intro\n## A\n\ntexto\n```md\n## Falso\n```\n~~~\n## Falso 2\n~~~\n## B\nfim\n";
    const sections = splitH2Sections(body);
    expect(sections.map((s) => s.heading)).toEqual(["A", "B"]);
    expect(sections[0]?.content).toContain("## Falso");
    expect(sections[1]?.content).toBe("fim");
  });

  it("aceita CRLF", () => {
    expect(splitH2Sections("## A\r\nx\r\n## B\r\ny\r\n")).toEqual([
      { heading: "A", content: "x" },
      { heading: "B", content: "y" },
    ]);
  });

  it("lista só os ### fora de código", () => {
    expect(listH3("### Um\n```\n### Falso\n```\n### Dois\n#### Fundo")).toEqual(["Um", "Dois"]);
  });
});
