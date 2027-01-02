import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LessonAside } from "./LessonAside.tsx";
import { lessonOutline } from "./outline.ts";

vi.mock("../ui/Icon.tsx", () => ({ Icon: ({ name }: { name: string }) => <i data-icon={name} /> }));
// A leitura já passou de tudo: a seção atual é a última.
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useState: () => [2, () => {}] };
});

const outline = lessonOutline("### Filas\n", "decidir", true);
const icons = (answered: boolean) =>
  [...renderToStaticMarkup(<LessonAside outline={outline} courseId="sd" lessonId="01-a" answered={answered} />).matchAll(/data-icon="(\w+)"/g)].map((match) => match[1]);

describe("LessonAside", () => {
  it("só marca o exercício como feito depois da resposta enviada", () => {
    // Filas, exemplo, exercício, checagem e o atalho para perguntar.
    expect(icons(false).slice(0, 4)).toEqual(["check", "check", "circleProgress", "circle"]);
    expect(icons(true).slice(0, 4)).toEqual(["check", "check", "check", "circle"]);
  });

  it("não ganha ✓ quando a leitura passou do exercício sem resposta", () => {
    expect(icons(false)[2]).not.toBe("check");
  });
});
