import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PrivacyNotice, privacyMapUrl } from "./PrivacyNotice.tsx";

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

  it("leva ao mapa de privacidade fora do app", () => {
    expect(privacyMapUrl).toMatch(/docs\/mapa-privacidade\.md$/);
    expect(html).toContain(`href="${privacyMapUrl}" target="_blank" rel="noopener noreferrer">Ver o mapa completo</a>`);
  });
});
