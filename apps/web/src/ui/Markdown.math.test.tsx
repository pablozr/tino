import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown.tsx";

const lesson = (text: string) => renderToStaticMarkup(<Markdown highlight>{text}</Markdown>);

describe("Markdown: fórmulas da aula", () => {
  it("desenha fórmula no meio da frase em MathML, sem o HTML visual do KaTeX", () => {
    const html = lesson("O quórum é $$\\frac{n}{2} + 1$$ réplicas.");
    expect(html).toContain("<math");
    expect(html).toContain("<mfrac>");
    expect(html).toContain('<annotation encoding="application/x-tex">\\frac{n}{2} + 1</annotation>');
    expect(html).not.toContain("katex-html");
    expect(html).not.toContain("style=");
    expect(html).toMatch(/^<div[^>]*><p>O quórum é <span class="katex">/);
  });

  it("desenha fórmula em bloco e o bloco ```math", () => {
    for (const text of ["$$\n\\sum_{i=1}^{n} x_i\n$$", "```math\n\\sum_{i=1}^{n} x_i\n```"]) {
      const html = lesson(text);
      expect(html).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">');
      expect(html).toContain("<munderover>");
      expect(html).not.toContain("<pre");
    }
  });

  it("$ sozinho segue texto: valores em reais não viram fórmula", () => {
    const html = lesson("Custa R$ 5 e depois R$ 10.");
    expect(html).toContain("Custa R$ 5 e depois R$ 10.");
    expect(html).not.toContain("<math");
  });

  it("fórmula inválida mostra o texto original, sem cor fixa nem mensagem de erro", () => {
    const html = lesson("Veja $$\\frac{a}{$$ aqui.");
    expect(html).toContain("<code>\\frac{a}{</code>");
    expect(html).not.toContain("<math");
    expect(html).not.toContain("katex-error");
    expect(html).not.toContain("color");
    expect(html).not.toContain("ParseError");
  });

  it("comando desconhecido também volta ao texto original", () => {
    const html = lesson("Veja $$\\naoexiste{x}$$.");
    expect(html).toContain("<p>Veja <code>\\naoexiste{x}</code>.</p>");
  });

  it("fórmula inválida em item de lista e tabela continua na frase", () => {
    const html = lesson("- item $$\\frac{a}{$$\n\n| a |\n| - |\n| $$\\frac{b}{$$ |");
    expect(html).toContain("<li>item <code>\\frac{a}{</code></li>");
    expect(html).toContain("<td><code>\\frac{b}{</code></td>");
  });

  it("não cria link nem HTML a partir da fórmula", () => {
    const html = lesson("$$\\href{javascript:alert(1)}{x}$$ $$\\url{https://example.com}$$ $$\\htmlId{a}{x}$$ $$\\includegraphics{https://example.com/x.png}$$");
    expect(html).not.toContain("<a");
    expect(html).not.toContain("href=");
    expect(html).toContain("<code>\\href{javascript:alert(1)}{x}</code>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain('id="a"');
  });

  it("fórmula em bloco inválida volta ao bloco de código com o texto original", () => {
    const html = lesson("$$\n\\frac{a}{\n$$");
    expect(html).toMatch(/<pre><code>\\frac\{a\}\{<\/code><\/pre>/);
    expect(html).not.toContain("<math");
  });

  it("HTML no meio da fórmula vira texto escapado, não elemento", () => {
    const html = lesson("$$\\text{<img src=x onerror=alert(1)>}$$");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("o chat não desenha fórmulas", () => {
    const html = renderToStaticMarkup(<Markdown>{"$$x^2$$"}</Markdown>);
    expect(html).not.toContain("<math");
    expect(html).toContain("$$x^2$$");
  });
});
