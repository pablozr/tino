import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ProgressAside } from "./ProgressAside.tsx";

const last14 = [true, true, false, true, false, false, false, true, true, true, false, true, true, false];

describe("ProgressAside", () => {
  it("mostra plano, estudo, aulas e o histórico", () => {
    const html = renderToStaticMarkup(
      <ProgressAside
        andamento={{
          plan: { week: 3, total: 8 },
          course: { id: "sd", title: "Sistemas distribuídos", done: 2, total: 9 },
          last14,
          sessions14: 8,
          streakNote: "Você faltou 3 dias seguidos na semana retrasada.",
          trail: null,
        }}
      />,
    );
    expect(html).toContain("Semana 3 de 8");
    expect(html).toContain("Estudo");
    expect(html).toContain("Sistemas distribuídos");
    expect(html).toContain("2 de 9");
    expect(html).toContain("8 sessões");
    expect(html).toContain("8 dias com sessão, 6 sem");
    expect(html.match(/<span class="[^"]*cell/g)).toHaveLength(14);
    expect(html).toContain("Você faltou 3 dias seguidos");
    expect(html).not.toContain("Acerto");
  });

  it("omite plano e estudo quando não existem", () => {
    const html = renderToStaticMarkup(
      <ProgressAside andamento={{ plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null }} />,
    );
    expect(html).not.toContain("Plano");
    expect(html).not.toContain("Estudo");
    expect(html).toContain("0 sessões");
  });

  it("usa o singular com uma sessão", () => {
    const html = renderToStaticMarkup(
      <ProgressAside andamento={{ plan: null, course: null, last14: [], sessions14: 1, streakNote: null, trail: null }} />,
    );
    expect(html).toContain("1 sessão<");
    expect(html).not.toContain("1 sessões");
  });

  it("liga ao próximo passo da trilha quando existe", () => {
    const html = renderToStaticMarkup(
      <ProgressAside
        andamento={{
          plan: null,
          course: null,
          last14: [],
          sessions14: 0,
          streakNote: null,
          trail: { courseId: "sd", courseTitle: "Sistemas distribuídos", label: "Quórum" },
        }}
      />,
    );
    expect(html).toContain('href="#/trilha/sd"');
    expect(html).toContain(
      'Próximo na trilha: <span lang="pt-BR">Quórum</span> · <span lang="pt-BR">Sistemas distribuídos</span>',
    );
  });

  it("não mostra o cartão da trilha sem próximo passo", () => {
    const html = renderToStaticMarkup(
      <ProgressAside andamento={{ plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null }} />,
    );
    expect(html).not.toContain("Próximo na trilha");
  });

  it("em inglês, traduz plano, estudo, aulas, histórico e próximo passo da trilha", () => {
    const html = renderToStaticMarkup(
      <LanguageContext.Provider value="en">
        <ProgressAside
          andamento={{
            plan: { week: 3, total: 8 },
            course: { id: "sd", title: "Sistemas distribuídos", done: 2, total: 9 },
            last14,
            sessions14: 8,
            streakNote: null,
            trail: { courseId: "sd", courseTitle: "Sistemas distribuídos", label: "Quórum" },
          }}
        />
      </LanguageContext.Provider>,
    );
    expect(html).toContain('aria-label="Progress"');
    expect(html).toContain("Plan");
    expect(html).toContain("Week 3 of 8");
    expect(html).toContain("Course");
    expect(html).toContain("Lessons");
    expect(html).toContain("2 of 9");
    expect(html).toContain("8 sessions");
    expect(html).toContain("Sessions in the last 14 days: 8 days with a session, 6 without");
    expect(html).toContain(
      'Next on the learning path: <span lang="pt-BR">Quórum</span> · <span lang="pt-BR">Sistemas distribuídos</span>',
    );
    expect(html).toContain("Last 14 days");
    expect(html).not.toContain("Últimos 14 dias");
  });
});
