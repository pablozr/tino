import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayResponse, Trail } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { TrailScreen } from "./TrailScreen.tsx";

const trail: Trail = {
  courseId: "sd",
  title: "Sistemas distribuídos",
  mapped: "full",
  next: { lessonId: "02-filas", nodeId: "fila" },
  units: [
    {
      lessonId: "01-intro",
      title: "Introdução",
      written: true,
      nodes: [
        { id: "rede", label: "rede", state: "firme", requires: [], lessonOnly: false },
        { id: "latencia", label: "latência", state: "fragil", requires: ["rede"], lessonOnly: false },
      ],
    },
    {
      lessonId: "02-filas",
      title: "Filas",
      written: false,
      nodes: [
        { id: "fila", label: "fila", state: "liberado", requires: ["rede"], lessonOnly: false },
        { id: "backpressure", label: "backpressure", state: "trancado", requires: ["fila"], lessonOnly: false },
      ],
    },
  ],
};

const today: TodayResponse = {
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  session: {
    version: 1,
    date: "2026-12-11",
    source: "agent",
    rationale: "Revisão primeiro.",
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: [
      {
        id: "rev",
        kind: "review",
        title: "Revisão",
        minutes: 5,
        status: "pending",
        lessonRef: { courseId: "sd", lessonId: "01-intro" },
        cards: [{ id: "c1", kind: "texto", prompt: "O que é latência?", status: "pending" }],
      },
    ],
  },
};

function render(data: Trail, withReview = false) {
  const client = new QueryClient();
  client.setQueryData([...queryKeys.trail, "sd"], data);
  client.setQueryData([...queryKeys.mistakes, "sd"], { mistakes: [] });
  if (withReview) client.setQueryData(queryKeys.today, today);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <TrailScreen courseId="sd" />
    </QueryClientProvider>,
  );
}

describe("TrailScreen com a trilha carregada", () => {
  it("mostra o título do curso e a volta ao estudo", () => {
    const html = render(trail);
    expect(html).toContain("Sistemas distribuídos");
    expect(html).toContain('href="#/estudo/sd"');
    expect(html).not.toContain("Montar o mapa");
  });

  it("liga aula escrita à aula, aula por escrever ao pedido pronto na conversa e deixa o trancado sem link", () => {
    const html = render(trail);
    expect(html).toContain('href="#/aula/sd/01-intro"');
    expect(html).toContain('href="#/orientador?draft=');
    expect(html).not.toContain("#/revisao/");
  });

  it("conceito frágil com revisão pendente hoje leva à revisão", () => {
    expect(render(trail, true)).toContain('href="#/revisao/sd/01-intro"');
  });

  it("deixa a região de aviso montada e vazia antes de um clique em nó trancado, depois do mapa", () => {
    const html = render(trail);
    expect(html).toContain('<p role="status" class="sr-only"></p>');
    expect(html.indexOf('role="status"')).toBeGreaterThan(html.indexOf("Trilha de Sistemas distribuídos"));
  });

  it("sem mapa, explica e oferece montar", () => {
    const html = render({ ...trail, mapped: "none", next: null, units: [] });
    expect(html).toContain("Este estudo ainda não tem mapa de conceitos.");
    expect(html).toContain("Montar o mapa");
  });

  it("com mapa parcial, avisa e ainda mostra o mapa", () => {
    const html = render({ ...trail, mapped: "partial" });
    expect(html).toContain("Algumas aulas ainda estão fora do mapa.");
    expect(html).toContain("Montar o mapa");
    expect(html).toContain('href="#/aula/sd/01-intro"');
  });
});
