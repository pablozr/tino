import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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
});
