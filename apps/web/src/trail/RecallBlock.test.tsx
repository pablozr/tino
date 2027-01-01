import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { RecallBlock } from "./RecallBlock.tsx";

describe("RecallBlock", () => {
  it("mostra o percentual e a contagem", () => {
    const html = renderToStaticMarkup(<RecallBlock recall={{ graded: 10, right: 8 }} />);
    expect(html).toContain("Lembrança depois de 7 dias");
    expect(html).toContain("lembrou 80% (8 de 10)");
  });

  it("não aparece enquanto nenhum cartão ficou uma semana sem ser visto", () => {
    expect(renderToStaticMarkup(<RecallBlock recall={{ graded: 0, right: 0 }} />)).toBe("");
  });

  it("segue o idioma do app", () => {
    const html = renderToStaticMarkup(<LanguageContext.Provider value="en"><RecallBlock recall={{ graded: 3, right: 1 }} /></LanguageContext.Provider>);
    expect(html).toContain("recalled 33% (1 of 3)");
  });
});
