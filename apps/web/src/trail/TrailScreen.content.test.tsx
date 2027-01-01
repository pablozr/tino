// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayResponse, Trail } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function render(data: Trail, withReview = false) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData([...queryKeys.trail, "sd"], data);
  client.setQueryData([...queryKeys.mistakes, "sd"], { mistakes: [] });
  if (withReview) client.setQueryData(queryKeys.today, today);
  act(() => root.render(
    <QueryClientProvider client={client}>
      <TrailScreen courseId="sd" />
    </QueryClientProvider>,
  ));
}

const stop = (title: string) => [...host.querySelectorAll<HTMLButtonElement>("ol button")].find((item) => item.textContent?.includes(title))!;
const choose = (title: string) => act(() => stop(title).click());
const detail = () => host.querySelector<HTMLElement>("[aria-live]")!;
const action = () => detail().querySelector("a");

describe("TrailScreen com a trilha carregada", () => {
  it("abre na aula do próximo passo, com a volta ao estudo", () => {
    render(trail);
    expect(host.querySelector("h1")?.textContent).toBe("Sistemas distribuídos");
    expect(host.querySelector('a[href="#/estudo/sd"]')).not.toBeNull();
    expect(stop("Filas").getAttribute("aria-pressed")).toBe("true");
    expect(stop("Filas").textContent).toContain("Próximo passo");
    expect(detail().getAttribute("aria-label")).toBe("Filas");
    expect(host.textContent).not.toContain("Montar o mapa");
  });

  it("escolher outra aula troca o detalhe e o link", () => {
    render(trail);
    expect(action()?.getAttribute("href")).toContain("#/orientador?draft=");
    expect(action()?.textContent).toBe("Pedir aula");
    choose("Introdução");
    expect(stop("Introdução").getAttribute("aria-pressed")).toBe("true");
    expect(stop("Filas").getAttribute("aria-pressed")).toBe("false");
    expect(action()?.getAttribute("href")).toBe("#/aula/sd/01-intro");
    expect(action()?.textContent).toBe("Abrir a aula");
  });

  it("diz o estado de cada conceito e o que falta para destrancar", () => {
    render(trail);
    const concepts = [...detail().querySelectorAll("li")].map((item) => item.textContent);
    expect(concepts).toEqual(["filaa estudar", "backpressurePrecisa de: filatrancado"]);
  });

  it("aula toda trancada não oferece ação", () => {
    const [intro, queues] = trail.units;
    render({ ...trail, units: [intro!, { ...queues!, nodes: queues!.nodes.map((node) => ({ ...node, state: "trancado" as const })) }], next: { lessonId: "01-intro", nodeId: "latencia" } });
    choose("Filas");
    expect(action()).toBeNull();
  });

  it("conceito frágil com revisão pendente hoje leva à revisão", () => {
    render(trail, true);
    choose("Introdução");
    expect(action()?.getAttribute("href")).toBe("#/revisao/sd/01-intro");
    expect(action()?.textContent).toBe("Revisar");
  });

  it("sem mapa, explica e oferece montar", () => {
    render({ ...trail, mapped: "none", next: null, units: [] });
    expect(host.textContent).toContain("Este estudo ainda não tem mapa de conceitos.");
    expect(host.textContent).toContain("Montar o mapa");
  });

  it("com mapa parcial, avisa e ainda mostra o caminho", () => {
    render({ ...trail, mapped: "partial" });
    expect(host.textContent).toContain("Algumas aulas ainda estão fora do mapa.");
    expect(host.textContent).toContain("Montar o mapa");
    expect(stop("Introdução")).toBeDefined();
  });

  it("sem próximo passo, abre na aula que pede revisão", () => {
    const [intro, queues] = trail.units;
    const firm = { ...intro!, nodes: [{ ...intro!.nodes[0]! }] };
    const weak = { ...queues!, nodes: [{ ...queues!.nodes[0]!, state: "fragil" as const }] };
    render({ ...trail, next: null, units: [firm, weak] });
    expect(detail().getAttribute("aria-label")).toBe("Filas");
    expect(host.textContent).not.toContain("Próximo passo");
  });

  it("sem próximo passo e sem revisão, abre na primeira aula", () => {
    const units = trail.units.map((unit) => ({ ...unit, nodes: unit.nodes.map((node) => ({ ...node, state: "firme" as const })) }));
    render({ ...trail, next: null, units });
    expect(detail().getAttribute("aria-label")).toBe("Introdução");
  });

  const walked = () => [...host.querySelectorAll("ol > li")].map((li) => li.hasAttribute("data-walked"));

  it("a linha percorrida para no próximo passo", () => {
    const [intro, queues] = trail.units;
    render({ ...trail, next: { ...trail.next!, lessonId: queues!.lessonId }, units: [intro!, queues!] });
    expect(walked()).toEqual([true, false]);
  });

  it("a linha percorrida não atravessa aula trancada, mesmo sem próximo passo", () => {
    const [intro, queues] = trail.units;
    const locked = { ...queues!, nodes: queues!.nodes.map((node) => ({ ...node, state: "trancado" as const })) };
    render({ ...trail, next: null, units: [intro!, locked, { ...locked, lessonId: "03-fim", title: "Fim" }] });
    expect(walked()).toEqual([false, false, false]);
  });
});
