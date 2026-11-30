import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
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
    expect(html).toContain("Havia uma chave da API no ambiente");
  });

  it("avisa quando a origem da credencial é inesperada, sem mostrar valores", () => {
    const html = renderToStaticMarkup(<EnvNotice tutor={{ ...clean, lastApiKeySource: "project" }} />);
    expect(html).toContain("origem da credencial: project");
  });
});
