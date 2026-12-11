import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentId, SkipLink, skipToContent } from "./SkipLink.tsx";

afterEach(() => vi.unstubAllGlobals());

describe("SkipLink", () => {
  it("aponta para o conteúdo com o texto Pular para o conteúdo", () => {
    const html = renderToStaticMarkup(<SkipLink />);
    expect(html).toContain(`href="#${contentId}"`);
    expect(html).toContain("Pular para o conteúdo");
  });

  it("move o foco para o conteúdo sem trocar a rota do hash", () => {
    const focus = vi.fn();
    vi.stubGlobal("document", { getElementById: (id: string) => (id === contentId ? { focus } : null) });
    const preventDefault = vi.fn();
    skipToContent({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
  });
});
