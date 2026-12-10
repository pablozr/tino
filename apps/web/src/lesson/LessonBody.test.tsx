import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LessonBody } from "./LessonBody.tsx";
import { lessonOutline } from "./outline.ts";

function render(explanation: string) {
  return renderToStaticMarkup(<LessonBody explanation={explanation} outline={lessonOutline(explanation, "decidir", false)} />);
}

describe("LessonBody", () => {
  it("dá a cada ### a âncora do sumário", () => {
    const html = render("Intro\n\n### Entrega pelo menos uma vez\n\ntexto\n\n### Entrega pelo menos uma vez\n");
    expect(html).toContain('<h3 id="entrega-pelo-menos-uma-vez">');
    expect(html).toContain('<h3 id="entrega-pelo-menos-uma-vez-2">');
  });

  it("descarta HTML embutido em vez de renderizá-lo", () => {
    const html = render("Oi <script>alert(1)</script> <img src=x onerror=alert(1)> tchau");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("tchau");
  });

  it("desenha tabela, destaque, svg e diagrama com os blocos do chat", () => {
    const html = render(
      [
        "### Opções",
        "",
        "| a | b |\n| - | - |\n| 1 | 2 |",
        "",
        "> Guarde isto",
        "",
        '```svg\n<svg viewBox="0 0 4 4"><rect/></svg>\n```',
        "",
        "```mermaid\nflowchart LR\n  A --> B\n```",
      ].join("\n"),
    );
    expect(html).toContain("<table>");
    expect(html).toContain("callout");
    expect(html).toContain("<img");
    expect(html).toContain("Diagrama");
    expect(html).toContain('<h3 id="opcoes">');
  });

  it("mantém a aula de pé com svg e diagrama inválidos, mostrando o código", () => {
    const html = render("Antes\n\n```svg\n<div>oi</div>\n```\n\n```mermaid\n\n```\n\nDepois");
    expect(html).toContain("SVG inválido");
    expect(html).toContain("Não foi possível desenhar o diagrama");
    expect(html).toContain("Antes");
    expect(html).toContain("Depois");
  });

  it("deixa código comum como código", () => {
    const html = render("```text\nconst a = 1;\n```");
    expect(html).toContain("<pre");
    expect(html).toContain("const a = 1;");
  });

  it("colore o código de linguagem conhecida", () => {
    const html = render("```ts\nconst a = 1; // um\n```");
    expect(html).toContain("hljs-keyword");
    expect(html).toContain("hljs-number");
    expect(html).toContain("hljs-comment");
  });

  it("deixa linguagem desconhecida ou ausente como bloco simples, sem erro", () => {
    for (const fence of ["```klingon\nqapla 1\n```", "```\nqapla 1\n```"]) {
      const html = render(fence);
      expect(html).toContain("<pre");
      expect(html).toContain("qapla 1");
      expect(html).not.toContain("hljs-");
    }
  });

  it("não colore texto de svg nem de mermaid e continua desenhando", () => {
    const html = render('```svg\n<svg viewBox="0 0 4 4"><rect width="4" height="4"/></svg>\n```\n\n```mermaid\nflowchart LR\n  A --> B\n```');
    expect(html).not.toContain("SVG inválido");
    expect(html).toContain("<img");
    expect(html).toContain("Diagrama");
  });

  it("aula antiga, só de texto, continua sendo texto", () => {
    const html = render("### Título\n\n- um\n- dois\n\nTexto **forte**.");
    expect(html).toContain("<li>um</li>");
    expect(html).toContain("<strong>forte</strong>");
  });
});
