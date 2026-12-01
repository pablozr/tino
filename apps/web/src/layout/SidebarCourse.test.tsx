import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { OverviewCourse } from "@tino/core";
import { SidebarCourse } from "./SidebarCourse.tsx";

const lesson = (id: string) => ({ id, title: id, summary: "s", minutes: 10, hasCheck: false, written: true as const });
const course: OverviewCourse = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "g",
  lessons: [lesson("01-intro"), lesson("02-filas")],
  planned: [],
  total: 5,
  done: 1,
  completed: ["01-intro"],
  next: { id: "02-filas", title: "Filas" },
};

describe("SidebarCourse", () => {
  it("mostra concluídas de total e abre a próxima aula", () => {
    const html = renderToStaticMarkup(<SidebarCourse course={course} />);
    expect(html).toContain("1/5");
    expect(html).toContain('href="#/aula/sd/02-filas"');
  });

  it("sem próxima aula, abre a primeira escrita", () => {
    const html = renderToStaticMarkup(<SidebarCourse course={{ ...course, done: 2, next: null }} />);
    expect(html).toContain('href="#/aula/sd/01-intro"');
  });

  it("sem aulas escritas, leva ao orientador", () => {
    const html = renderToStaticMarkup(<SidebarCourse course={{ ...course, lessons: [], done: 0, next: null }} />);
    expect(html).toContain('href="#/orientador"');
  });
});
