import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ServerNotice } from "./ServerNotice.tsx";

describe("ServerNotice", () => {
  it("no desktop, diz a porta e aponta o Tentar religar da bandeja", () => {
    const html = renderToStaticMarkup(<ServerNotice port={47821} desktop />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("o servidor na porta 47821");
    expect(html).toContain("Tentar religar o servidor");
  });

  it("no navegador, não fala de bandeja", () => {
    const html = renderToStaticMarkup(<ServerNotice port={null} desktop={false} />);
    expect(html).toContain("falar com o servidor.");
    expect(html).not.toContain("bandeja");
  });
});
