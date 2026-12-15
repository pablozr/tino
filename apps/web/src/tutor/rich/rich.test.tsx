import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../../language/language.ts";
import { Markdown } from "../../ui/Markdown.tsx";
import { chatComponents } from "./chat-components.tsx";
import { codeLanguage } from "./CodeBlock.tsx";

function render(source: string, live = false, language: "pt" | "en" = "pt") {
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <Markdown components={chatComponents(source, live)}>{source}</Markdown>
    </LanguageContext>,
  );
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

  it("dá ao svg o nome que ele mesmo traz, e só Ilustração quando não traz", () => {
    const named = render('```svg\n<svg viewBox="0 0 4 4"><title>Líder e réplicas</title><desc>Duas cópias.</desc><rect/></svg>\n```');
    expect(named).toContain('alt="Ilustração: Líder e réplicas. Duas cópias."');
    expect(render('```svg\n<svg viewBox="0 0 4 4"><rect/></svg>\n```')).toContain('alt="Ilustração"');
  });

  it("acrescenta xmlns ao svg que não tem", () => {
    const html = render('```svg\n<svg viewBox="0 0 4 4"><rect/></svg>\n```');
    expect(html).toContain(encodeURIComponent(' xmlns="http://www.w3.org/2000/svg" viewBox'));
  });

  it("dá ao svg sem fonte a fonte do app, porque como imagem ele não herda a da página", () => {
    const html = render('```svg\n<svg viewBox="0 0 4 4"><text>Líder</text></svg>\n```');
    // O React escapa as aspas simples do atributo src como &#x27;.
    expect(html).toContain(encodeURIComponent('<svg font-family="system-ui, -apple-system, '));
    expect(html).toContain(encodeURIComponent(' sans-serif" xmlns='));
  });

  it("respeita a fonte que o svg já define", () => {
    const html = render('```svg\n<svg xmlns="http://www.w3.org/2000/svg" font-family="monospace" viewBox="0 0 4 4"><text>x</text></svg>\n```');
    expect(html).toContain(encodeURIComponent('font-family="monospace"'));
    expect(html).not.toContain(encodeURIComponent("system-ui"));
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

  it("dá ao código comum cabeçalho com a linguagem e Copiar, sem Ampliar", () => {
    const html = render("```ts\nconst a = 1;\n```");
    expect(html).toContain("const a = 1;");
    expect(html).toContain(">ts</span>");
    expect(html).toContain("Copiar");
    expect(html).not.toContain("Ampliar");
  });

  it("deixa o código rolável pelo teclado e com nome", () => {
    const html = render("```ts\nconst a = 1;\n```");
    expect(html).toMatch(/<pre[^>]*tabindex="0"/);
    expect(html).toMatch(/<pre[^>]*role="region"/);
    expect(html).toMatch(/<pre[^>]*aria-label="Código ts"/);
  });

  it("na aula, com realce de sintaxe, mantém cores, linguagem e foco", () => {
    const source = "```python\nx = 1\n```";
    const html = renderToStaticMarkup(
      <Markdown highlight components={chatComponents(source, false)}>
        {source}
      </Markdown>,
    );
    expect(html).toContain("hljs-");
    expect(html).toMatch(/<pre[^>]*aria-label="Código python"/);
  });

  it("código sem linguagem ganha nome genérico", () => {
    const html = render("```\nls -la\n```");
    expect(html).toMatch(/<pre[^>]*aria-label="Código"/);
    expect(html).toContain("ls -la");
  });

  it("em inglês traduz cartões, avisos e ações dos blocos ricos", () => {
    const table = render("| a | b |\n| - | - |\n| 1 | 2 |", false, "en");
    expect(table).toContain("Table");
    expect(table).toContain("Copy");
    expect(table).toContain("Expand");
    expect(table).toContain('aria-label="Table"');
    expect(table).not.toContain("Tabela");

    const svg = render("```svg\n<div>oi</div>\n```", false, "en");
    expect(svg).toContain("Illustration");
    expect(svg).toContain("Invalid SVG");
    expect(svg).toContain("Copy");
    expect(svg).not.toContain("Ilustração");

    const named = render('```svg\n<svg viewBox="0 0 4 4"><title>Leader and replicas</title><rect/></svg>\n```', false, "en");
    expect(named).toContain('alt="Illustration: Leader and replicas"');

    const drawing = render("```mermaid\ngraph LR; A-->B\n```", false, "en");
    expect(drawing).toContain("Diagram");
    expect(drawing).toContain("Drawing the diagram…");

    const live = render('```svg\n<svg viewBox="0 0 4 4"><rect/></svg>\n```', true, "en");
    expect(live).toContain("Drawing…");
    expect(live).not.toContain("Desenhando");
  });

  it("em inglês o bloco de código fala inglês", () => {
    const html = render("```ts\nconst a = 1;\n```", false, "en");
    expect(html).toMatch(/<pre[^>]*aria-label="Code in ts"/);
    expect(html).toContain('aria-label="Copy code in ts"');
    expect(html).toContain("Copy");
    expect(html).not.toContain("Código");
    const plain = render("```\nls -la\n```", false, "en");
    expect(plain).toMatch(/<pre[^>]*aria-label="Code"/);
    expect(plain).toContain('aria-label="Copy code"');
    expect(plain).toContain(">code</span>");
  });
});

describe("codeLanguage", () => {
  it("lê a linguagem da classe, também com o realce de sintaxe", () => {
    expect(codeLanguage("language-ts")).toBe("ts");
    expect(codeLanguage("hljs,language-python")).toBe("python");
    expect(codeLanguage("hljs language-sql")).toBe("sql");
    expect(codeLanguage("")).toBe("");
  });

  it("o código tem um aviso vivo para anunciar a cópia", () => {
    const html = render("```ts\nconst a = 1;\n```");
    expect(html).toContain('<span role="status" class="sr-only"></span>');
  });
});
