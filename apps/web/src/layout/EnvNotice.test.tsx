import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { EnvNotice } from "./EnvNotice.tsx";

const clean = { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null };

describe("EnvNotice", () => {
  it("fica oculto quando o orientador usa a assinatura", () => {
    expect(renderToStaticMarkup(<EnvNotice tutor={clean} />)).toBe("");
    expect(renderToStaticMarkup(<EnvNotice tutor={{ ...clean, lastApiKeySource: "none" }} />)).toBe("");
    expect(renderToStaticMarkup(<EnvNotice tutor={{ ...clean, lastApiKeySource: "oauth" }} />)).toBe("");
  });

  it("avisa que a chave do ambiente é ignorada", () => {
    const html = renderToStaticMarkup(<EnvNotice tutor={{ ...clean, apiKeyWasSet: true }} />);
    expect(html).toContain("Uma chave da API estava definida no ambiente");
    expect(html).toContain("usa a sua assinatura");
  });

  it("avisa quando a origem do acesso é inesperada, sem mostrar valores", () => {
    const html = renderToStaticMarkup(<EnvNotice tutor={{ ...clean, lastApiKeySource: "project" }} />);
    expect(html).toContain("não está usando a sua assinatura");
    expect(html).toContain("O acesso veio de: project.");
  });

  it("em inglês, dá os mesmos dois avisos", () => {
    const render = (tutor: Parameters<typeof EnvNotice>[0]["tutor"]) =>
      renderToStaticMarkup(<LanguageContext value="en"><EnvNotice tutor={tutor} /></LanguageContext>);
    expect(render({ ...clean, apiKeyWasSet: true })).toContain("Tino ignores it and uses your subscription.");
    expect(render({ ...clean, lastApiKeySource: "project" })).toContain("Access came from: project.");
  });
});
