import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LessonOutlineLine } from "./LessonAside.tsx";
import { lessonOutline } from "./outline.ts";

describe("LessonOutlineLine", () => {
  it("lista as seções da aula e o link para perguntar sobre ela", () => {
    const outline = lessonOutline("### Ideia\n\ntexto\n\n### Exemplo real\n", "prever", false);
    const html = renderToStaticMarkup(<LessonOutlineLine outline={outline} courseId="sd" lessonId="02-consistencia" />);
    expect(html).toContain('aria-label="Nesta aula"');
    for (const entry of outline) expect(html).toContain(`>${entry.label}<`);
    expect(html).toContain('href="#/estudo/sd?lesson=02-consistencia"');
    expect(html).toContain("Perguntar sobre esta aula");
  });
});
