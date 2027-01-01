import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LessonSources } from "./LessonSources.tsx";

describe("LessonSources", () => {
  it("mostra título e domínio, com o link externo isolado", () => {
    const html = renderToStaticMarkup(<LessonSources sources={[{ title: "Guia", url: "https://docs.example.com/a?b=1", asOf: "2026-10" }]} />);
    expect(html).toContain('<a href="https://docs.example.com/a?b=1" target="_blank" rel="noopener noreferrer">Guia</a>');
    expect(html).toContain(">docs.example.com</span>");
  });

  it("não cria link para endereço inválido ou fora de https", () => {
    const html = renderToStaticMarkup(
      <LessonSources sources={[{ title: "Script", url: "javascript:alert(1)", asOf: "x" }, { title: "Arquivo", url: "file:///c:/a", asOf: "x" }, { title: "Torto", url: "nada", asOf: "x" }, { title: "Antigo", url: "http://example.com", asOf: "x" }]} />,
    );
    expect(html).not.toContain("<a ");
    expect(html).toContain("Script");
    expect(html).toContain("Torto");
    expect(html).toContain("Antigo");
  });

  it("sem fontes, diz isso", () => {
    expect(renderToStaticMarkup(<LessonSources sources={undefined} />)).toContain("Esta aula foi escrita sem fonte consultada.");
  });
});
