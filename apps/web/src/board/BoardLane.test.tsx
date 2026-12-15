import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { BoardLane } from "./BoardLane.tsx";
import { InboxLane } from "./InboxLane.tsx";

const card = { id: "a", kind: "lesson" as const, title: "Outbox", minutes: 12, lessonRef: { courseId: "sd", lessonId: "03b" }, scheduledFor: null, completedAt: null, result: null, saved: null };
const lane = {
  courseId: "sd",
  title: "Sistemas distribuídos",
  done: 2,
  total: 5,
  idleDays: 4,
  accuracy: null,
  columns: {
    saved: [],
    todo: [card],
    week: [],
    done: [],
  },
};
const planned = { ...card, id: "b", kind: "planned" as const, title: "Saga", minutes: null, lessonRef: null };

const saved = {
  ...card,
  id: "saved:2026-11-30-hexagonal",
  kind: "saved" as const,
  title: "Hexagonal Architecture explained",
  minutes: null,
  lessonRef: null,
  saved: { id: "2026-11-30-hexagonal", kind: "link" as const, url: "https://www.youtube.com/watch?v=x", savedAt: new Date().toISOString() },
};

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>);
}

describe("BoardLane", () => {
  it("mostra progresso, tempo parado e abre a aula escrita", () => {
    const html = renderToStaticMarkup(<BoardLane lanes={[lane]} titled />);
    expect(html).toContain("2 de 5 aulas · parado há 4 dias");
    expect(html).toContain('href="#/aula/sd/03b"');
  });

  it("inclui o acerto da faixa na linha de progresso", () => {
    const stopped = renderToStaticMarkup(<BoardLane lanes={[{ ...lane, accuracy: 61 }]} titled />);
    expect(stopped).toContain("2 de 5 aulas · acerto 61% · parado há 4 dias");
    const active = renderToStaticMarkup(<BoardLane lanes={[{ ...lane, accuracy: 61, idleDays: 1 }]} titled />);
    expect(active).toContain("2 de 5 aulas · acerto 61%");
    expect(active).not.toContain("parado");
  });

  it("leva o card planejado ao orientador com o rascunho da aula", () => {
    const html = renderToStaticMarkup(<BoardLane lanes={[{ ...lane, columns: { ...lane.columns, todo: [planned] } }]} titled />);
    expect(html).toContain("ainda não escrita");
    expect(html).toContain("#/orientador?draft=");
    expect(html).toContain("Saga");
    const query = html.match(/href="#\/orientador\?([^"]+)"/)?.[1] ?? "";
    expect(new URLSearchParams(query).get("draft")).toBe('Escreva a aula "Saga" do estudo Sistemas distribuídos');
  });

  it("dá a cada coluna com cartões um título para o leitor e uma lista", () => {
    const html = renderToStaticMarkup(<BoardLane lanes={[lane]} titled />);
    // O nome da coluna é o título para o leitor; a contagem ao lado é só visual (quadro estreito).
    expect(html).toMatch(/<h3[^>]*>A fazer<span[^>]*aria-hidden="true"[^>]*>\d+<\/span><\/h3><ul/);
    expect(html).toMatch(/<li>.*Outbox.*<\/li>/);
    expect(html).not.toContain(">Guardado</h3>");
    expect(html).not.toContain(">Feito</h3>");
  });

  it("sem faixas junta os cursos e esconde o cabeçalho", () => {
    const other = { ...lane, courseId: "db", title: "Bancos", columns: { ...lane.columns, todo: [{ ...card, id: "c", title: "Índices" }] } };
    const html = renderToStaticMarkup(<BoardLane lanes={[lane, other]} titled={false} />);
    expect(html).not.toContain("<h2");
    expect(html).toContain("Outbox");
    expect(html).toContain("Índices");
  });

  it("em inglês, traduz a faixa, o rascunho da aula e os guardados sem assunto", () => {
    const inLane = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <LanguageContext.Provider value="en">
          <BoardLane lanes={[{ ...lane, accuracy: 61, columns: { ...lane.columns, todo: [planned] } }]} titled />
          <InboxLane cards={[saved, { ...saved, id: "saved:two" }]} />
        </LanguageContext.Provider>
      </QueryClientProvider>,
    );
    expect(inLane).toContain("2 of 5 lessons · accuracy 61% · idle for 4 days");
    expect(inLane).toContain("not written yet");
    const query = inLane.match(/href="#\/orientador\?([^"]+)"/)?.[1] ?? "";
    expect(new URLSearchParams(query).get("draft")).toBe('Write the lesson "Saga" for the course Sistemas distribuídos');
    expect(inLane).toContain("No subject");
    expect(inLane).toContain("2 saved items");
    expect(inLane).not.toContain("Guardados");
  });
});
