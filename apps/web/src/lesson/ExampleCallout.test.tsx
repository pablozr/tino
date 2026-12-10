import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExampleCallout } from "./ExampleCallout.tsx";

describe("ExampleCallout", () => {
  it("rotula o exemplo e mantém a âncora do índice", () => {
    const html = renderToStaticMarkup(<ExampleCallout example={"Pedido 812 chega **duas** vezes.\n\n| a | b |\n| - | - |\n| 1 | 2 |"} />);
    expect(html).toContain('id="exemplo"');
    expect(html).toContain("Exemplo");
    expect(html).toContain("<strong>duas</strong>");
    expect(html).toContain("<table>");
  });
});
