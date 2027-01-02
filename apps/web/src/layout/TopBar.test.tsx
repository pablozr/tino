import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TopBar } from "./TopBar.tsx";

describe("TopBar", () => {
  it("o título da tela é um h1 que pode receber o foco", () => {
    const html = renderToStaticMarkup(<TopBar title="Rumo" />);
    expect(html).toMatch(/<h1 tabindex="-1" class="[^"]*">Rumo<\/h1>/);
  });
});
