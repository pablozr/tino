import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../../ui/Markdown.tsx";
import { chatComponents } from "./chat-components.tsx";

function render(source: string, live = false) {
  return renderToStaticMarkup(<Markdown components={chatComponents(source, live)}>{source}</Markdown>);
}

describe("chatComponents", () => {
  it("põe a tabela num cartão com Copiar e Ampliar", () => {
    const html = render("| a | b |\n| - | - |\n| 1 | 2 |");
    expect(html).toContain("Tabela");
    expect(html).toContain("Copiar");
    expect(html).toContain("Ampliar");
    expect(html).toContain("<table>");
  });

  it("transforma citação em callout", () => {
    const html = render("> Lembre disto");
    expect(html).toContain("Lembre disto");
    expect(html).not.toContain("<blockquote");
    expect(html).toContain("callout");
  });

  it("desenha svg válido como imagem data:", () => {
    const html = render('```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><rect/></svg>\n```');
    expect(html).toContain('src="data:image/svg+xml;charset=utf-8,');
    expect(html).toContain("<img");
  });

  it("acrescenta xmlns ao svg que não tem", () => {
    const html = render('```svg\n<svg viewBox="0 0 4 4"><rect/></svg>\n```');
    expect(html).toContain(encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox'));
  });

  it("mostra svg inválido como código com aviso", () => {
    const html = render("```svg\n<div>oi</div>\n```");
    expect(html).toContain("SVG inválido");
    expect(html).toContain("<pre");
    expect(html).not.toContain("<img");
  });

  it("mostra o espaço reservado do mermaid antes de desenhar", () => {
    expect(render("```mermaid\ngraph LR; A-->B\n```")).toContain("Desenhando diagrama…");
  });

  it("com o turno em andamento mostra só o cartão de espera", () => {
    const html = render('```svg\n<svg viewBox="0 0 4 4"><rect/></svg>\n```', true);
    expect(html).toContain("Desenhando…");
    expect(html).not.toContain("<img");
  });

  it("mantém código comum como pre padrão", () => {
    const html = render("```ts\nconst a = 1;\n```");
    expect(html).toContain("const a = 1;");
    expect(html).not.toContain("Ampliar");
  });
});
