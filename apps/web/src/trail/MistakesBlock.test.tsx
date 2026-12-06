import type { RecurringMistake, TrailUnit } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MistakesBlock } from "./MistakesBlock.tsx";

const units: TrailUnit[] = [{ lessonId: "03-filas", title: "Filas e reentrega", written: true, nodes: [] }];

const mistakes: RecurringMistake[] = [
  {
    id: "entrega-unica",
    label: "acredita que a fila entrega cada mensagem uma única vez",
    count: 4,
    lastAt: "2026-12-01T10:00:00.000Z",
    lessons: [{ courseId: "sd", lessonId: "03-filas" }],
  },
];

describe("MistakesBlock", () => {
  it("mostra o erro, a contagem e o link para a aula", () => {
    const html = renderToStaticMarkup(<MistakesBlock courseId="sd" mistakes={mistakes} units={units} />);
    expect(html).toContain("acredita que a fila entrega cada mensagem uma única vez");
    expect(html).toContain("4 vezes");
    expect(html).toContain('href="#/aula/sd/03-filas"');
    expect(html).toContain("Filas e reentrega");
  });

  it("nao renderiza nada com a lista vazia", () => {
    expect(renderToStaticMarkup(<MistakesBlock courseId="sd" mistakes={[]} units={units} />)).toBe("");
  });
});
