import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ContextChips } from "./ContextChips.tsx";

/** O texto que sobra para o leitor de tela: tira o que é aria-hidden e as tags. */
function spoken(html: string): string {
  return html
    .replace(/<span aria-hidden="true">[^<]*<\/span>/g, "")
    .replace(/<svg[^>]*>.*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("ContextChips (card 242)", () => {
  it("as etiquetas são texto: sem botão, sem link, sem entrar no Tab", () => {
    const html = renderToStaticMarkup(<ContextChips lessonTitle="Filas" />);
    expect(html).not.toMatch(/<(button|a)\b/);
    expect(html).not.toContain("tabindex");
    expect(html).not.toContain("role=");
  });

  it("um ponto decorativo separa os itens, escondido do leitor de tela", () => {
    const html = renderToStaticMarkup(<ContextChips />);
    expect(html.match(/<span aria-hidden="true">·<\/span>/g)).toHaveLength(2);
    expect(html).toMatch(/perfil<\/span><span aria-hidden="true">·<\/span><span class="[^"]*">plano/);
  });

  it("o leitor de tela ouve o mesmo de antes", () => {
    expect(spoken(renderToStaticMarkup(<ContextChips />))).toBe("Com base em perfil plano hoje");
    expect(spoken(renderToStaticMarkup(<ContextChips lessonTitle="Filas e idempotência" />))).toBe(
      "Com base em perfil plano hoje Filas e idempotência",
    );
  });

  it("em inglês anuncia o que o orientador está lendo em inglês", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <ContextChips lessonTitle="Queues" />
      </LanguageContext>,
    );
    expect(spoken(html)).toBe("Based on profile plan today Queues");
    expect(html).not.toContain("Com base em");
  });
});
