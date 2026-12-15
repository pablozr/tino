import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ConfidenceButtons } from "./ConfidenceButtons.tsx";

describe("ConfidenceButtons", () => {
  it("mostra os três níveis em ordem, com os atalhos Alt 1 a 3", () => {
    const html = renderToStaticMarkup(<ConfidenceButtons disabled={false} onPick={() => {}} />);
    const labels = ["Chutando", "Acho que sei", "Tenho certeza"].map((label) => html.indexOf(label));
    expect(labels.every((at) => at >= 0)).toBe(true);
    expect(labels).toEqual([...labels].sort((a, b) => a - b));
    expect(html).toContain("Alt 1");
    expect(html).toContain("Alt 3");
    expect(html).not.toContain('disabled=""');
  });

  it("anuncia o atalho pelo aria-keyshortcuts e tira o Alt 1 do nome lido do botão", () => {
    const html = renderToStaticMarkup(<ConfidenceButtons disabled={false} onPick={() => {}} />);
    expect(html).toContain('aria-keyshortcuts="Alt+1"');
    expect(html).toContain('aria-keyshortcuts="Alt+3"');
    expect(html.match(/<kbd [^>]*aria-hidden="true"/g)).toHaveLength(3);
  });

  it("desabilita os três botões quando está desabilitado", () => {
    const html = renderToStaticMarkup(<ConfidenceButtons disabled onPick={() => {}} />);
    expect(html.match(/disabled=""/g)).toHaveLength(3);
  });

  it("em inglês mostra o grupo e os três níveis em inglês", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <ConfidenceButtons disabled={false} onPick={() => {}} />
      </LanguageContext>,
    );
    expect(html).toContain('aria-label="How sure are you?"');
    expect(html).toContain("Guessing");
    expect(html).toContain("I think I know");
    expect(html).not.toContain("Chutando");
  });
});
