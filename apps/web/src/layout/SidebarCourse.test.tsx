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
  archived: false,
  lastActivityAt: null,
};

describe("SidebarCourse", () => {
  it("mostra concluídas de total e abre o estudo", () => {
    const html = renderToStaticMarkup(<SidebarCourse course={course} current={false} />);
    expect(html).toContain("1/5");
    expect(html).toContain('href="#/estudo/sd"');
    expect(html).not.toContain("aria-current");
  });

  it("marca o estudo aberto", () => {
    const html = renderToStaticMarkup(<SidebarCourse course={course} current />);
    expect(html).toContain('aria-current="page"');
  });
});
