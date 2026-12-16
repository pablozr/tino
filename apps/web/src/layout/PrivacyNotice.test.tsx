import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { PrivacyNotice } from "./PrivacyNotice.tsx";

const docs = import.meta.glob("../../../../docs/*.md");

describe("PrivacyNotice", () => {
  const html = renderToStaticMarkup(<PrivacyNotice />);

  it("começa fechado, com o resumo Privacidade", () => {
    expect(html).toMatch(/^<details class="[^"]*"><summary>/);
    expect(html).not.toContain("<details open");
    expect(html).toContain("Privacidade</summary>");
  });

  it("diz o que fica no computador e o que vai ao Claude e à web", () => {
    expect(html).toContain("ficam neste computador");
    expect(html).toContain("enviam ao Claude");
    expect(html).toContain("acessam a web");
  });

  it.each([
    ["pt", "No piloto, se você escolher o Codex, o chat envia isso ao Codex"],
    ["en", "In the pilot, if you choose Codex, the chat sends this to Codex"],
  ] as const)("em %s diz que, no piloto, o chat vai para o Codex", (language, text) => {
    expect(renderToStaticMarkup(<LanguageContext value={language}><PrivacyNotice /></LanguageContext>)).toContain(text);
  });

  it.each([
    ["pt", "mapa-privacidade.md", "Ver o mapa completo"],
    ["en", "privacy-map.md", "See the full map"],
  ] as const)("em %s leva ao mapa de privacidade no mesmo idioma, fora do app", (language, file, label) => {
    const localized = renderToStaticMarkup(<LanguageContext value={language}><PrivacyNotice /></LanguageContext>);
    expect(localized).toContain(`href="https://github.com/pablozr/tino/blob/main/docs/${file}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    expect(Object.keys(docs)).toContain(`../../../../docs/${file}`);
  });
});
