import { describe, expect, it } from "vitest";
import { splitFrontmatter } from "./frontmatter.rules.ts";

describe("splitFrontmatter", () => {
  it("aceita BOM e normaliza quebras de linha do Windows no corpo", () => {
    expect(splitFrontmatter("\uFEFF---\r\ntitle: Exemplo\r\n---\r\nPrimeira linha\r\nSegunda linha\r\n"))
      .toEqual({ ok: true, value: { data: { title: "Exemplo" }, body: "Primeira linha\nSegunda linha\n" } });
  });

  it.each(["---\n---\nTexto.", "---\n# sem campos\n---\nTexto."])("aceita metadados vazios em %j", (md) => {
    expect(splitFrontmatter(md)).toEqual({ ok: true, value: { data: {}, body: "Texto." } });
  });

  it("distingue YAML inválido de um arquivo sem metadados", () => {
    expect(splitFrontmatter("---\ntitle: [sem fim\n---\nTexto.")).toMatchObject({
      ok: false,
      error: { message: expect.stringMatching(/^Metadados YAML inválidos: [^\n]+$/) },
    });
    expect(splitFrontmatter("Texto sem metadados.")).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining("precisa começar com um bloco de metadados") },
    });
  });
});
