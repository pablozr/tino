import type { OverviewCourse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { StudyAside } from "./StudyAside.tsx";

const lesson = (id: string, title: string) => ({ id, title, summary: "s", minutes: 10, hasCheck: false, written: true as const });

const course: OverviewCourse = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "Entender.",
  lessons: [lesson("01-intro", "Intro"), lesson("02-filas", "Filas")],
  planned: [{ id: "03-cache", title: "Cache" }],
  total: 3,
  done: 1,
  completed: ["01-intro"],
  next: { id: "02-filas", title: "Filas" },
  archived: false,
  lastActivityAt: null,
};

describe("StudyAside", () => {
  it("mostra o andamento e liga as aulas escritas", () => {
    const html = renderToStaticMarkup(<StudyAside course={course} />);
    expect(html).toContain("1 de 3");
    expect(html).toContain('href="#/aula/sd/01-intro"');
    expect(html).toContain('href="#/aula/sd/02-filas"');
  });

  it("liga a trilha do curso", () => {
    expect(renderToStaticMarkup(<StudyAside course={course} />)).toContain('href="#/trilha/sd"');
  });

  it("deixa a aula planejada sem link e marcada", () => {
    const html = renderToStaticMarkup(<StudyAside course={course} />);
    expect(html).toContain("Cache");
    expect(html).toContain("planejada");
    expect(html).not.toContain("03-cache");
  });

  it("a linha da aula inteira é o link, na mesma ordem de antes, depois de Trilha (card 238)", () => {
    const html = renderToStaticMarkup(<StudyAside course={course} />);
    const links = [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    expect(links).toEqual(["#/trilha/sd", "#/aula/sd/01-intro", "#/aula/sd/02-filas"]);
    // Ícone e título ficam dentro do link: o clique pega a linha toda.
    expect(html).toMatch(/<a href="#\/aula\/sd\/01-intro" class="[^"]*" lang="pt-BR"><svg[^>]*>.*?<\/svg>Intro<\/a>/);
  });

  it("em inglês, traduz estudo, aulas, trilha, progresso e aula planejada", () => {
    const html = renderToStaticMarkup(
      <LanguageContext.Provider value="en">
        <StudyAside course={course} />
      </LanguageContext.Provider>,
    );
    expect(html).toContain('aria-label="Course"');
    expect(html).toContain("Lessons");
    expect(html).toContain(">Learning path</a>");
    expect(html).toContain("1 of 3");
    expect(html).toContain("planned");
    expect(html).not.toContain("planejada");
    expect(html).not.toContain("Aulas");
    const empty = renderToStaticMarkup(
      <LanguageContext.Provider value="en">
        <StudyAside course={{ ...course, lessons: [], planned: [], total: 0, done: 0 }} />
      </LanguageContext.Provider>,
    );
    expect(empty).toContain("There are no lessons in the plan yet. Ask the tutor for the first lesson of this course.");
    expect(empty).toContain("Write request");
  });
});
