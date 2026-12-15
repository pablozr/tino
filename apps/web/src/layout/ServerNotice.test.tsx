import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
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

  it("em inglês, diz a porta e o que fazer", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <ServerNotice port={47821} desktop={false} />
      </LanguageContext>,
    );
    expect(html).toContain("Tino can&#x27;t reach the server on port 47821. Another program may be using that port. Check that the server is running.");
  });
});
