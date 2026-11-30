import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LessonBody } from "./LessonBody.tsx";
import { lessonOutline } from "./outline.ts";

function render(explanation: string) {
  return renderToStaticMarkup(<LessonBody explanation={explanation} outline={lessonOutline(explanation, "decidir", false)} />);
}

describe("LessonBody", () => {
  it("dá a cada ### a âncora do sumário", () => {
    const html = render("Intro\n\n### Entrega pelo menos uma vez\n\ntexto\n\n### Entrega pelo menos uma vez\n");
    expect(html).toContain('<h3 id="entrega-pelo-menos-uma-vez">');
    expect(html).toContain('<h3 id="entrega-pelo-menos-uma-vez-2">');
  });

  it("descarta HTML embutido em vez de renderizá-lo", () => {
    const html = render("Oi <script>alert(1)</script> <img src=x onerror=alert(1)> tchau");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("tchau");
  });
});
