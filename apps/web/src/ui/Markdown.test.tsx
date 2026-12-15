import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { Markdown } from "./Markdown.tsx";

describe("Markdown", () => {
  it("não colore o código por padrão, como no chat", () => {
    const html = renderToStaticMarkup(<Markdown>{"```ts\nconst a = 1;\n```"}</Markdown>);
    expect(html).toContain("const a = 1;");
    expect(html).not.toContain("hljs");
  });

  it("colore o código quando pedido", () => {
    const html = renderToStaticMarkup(<Markdown highlight>{"```ts\nconst a = 1;\n```"}</Markdown>);
    expect(html).toContain("hljs-keyword");
  });

  it("só o texto da aula leva a classe que fixa o tamanho do código em bloco", () => {
    const chat = renderToStaticMarkup(<Markdown>{"```ts\nconst a = 1;\n```"}</Markdown>);
    const lesson = renderToStaticMarkup(<Markdown highlight>{"```ts\nconst a = 1;\n```"}</Markdown>);
    expect(lesson).toMatch(/^<div class="[^"]*lesson/);
    expect(chat).not.toContain("lesson");
  });

  it("abre link externo em outra janela, mas nota de rodapé fica na página e não troca a rota", () => {
    const html = renderToStaticMarkup(<Markdown>{"[site](https://example.com) e nota[^1].\n\n[^1]: Texto da nota."}</Markdown>);
    expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">site</a>');
    // a referência guarda o id para a nota poder voltar a ela
    expect(html).toMatch(/<a id="user-content-fnref-1"[^>]*href="#user-content-fn-1"[^>]*>1<\/a>/);
    expect(html).not.toMatch(/<a [^>]*href="#user-content-fn[^"]*"[^>]*target=/);
  });

  it("anuncia as notas de rodapé em português", () => {
    const html = renderToStaticMarkup(<Markdown>{"nota[^1].\n\n[^1]: Texto da nota."}</Markdown>);
    expect(html).toContain(">Notas</h2>");
    expect(html).toContain('aria-label="Voltar à referência 1"');
    expect(html).not.toContain("Footnotes");
  });

  it("troca imagem de fora, que a CSP bloquearia, pelo texto alternativo", () => {
    const html = renderToStaticMarkup(<Markdown>{"Veja ![diagrama da fila](https://example.com/x.png) e ![](https://example.com/y.png)"}</Markdown>);
    expect(html).not.toContain("<img");
    expect(html).toContain("Imagem: diagrama da fila");
    expect(html).toMatch(/>Imagem<\/span>/);
  });

  it("em inglês, anuncia as notas de rodapé e a imagem em inglês", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <Markdown>{"note[^1] ![queue diagram](https://example.com/x.png)\n\n[^1]: Note text."}</Markdown>
      </LanguageContext>,
    );
    expect(html).toContain(">Notes</h2>");
    expect(html).toContain('aria-label="Back to reference 1"');
    expect(html).toContain("Image: queue diagram");
  });
});
