// @vitest-environment happy-dom
// A linha de Agora sobre o Rumo, e o aviso de uma escrita de aula cortada por recarregar.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DirectionsResponse, OverviewResponse, RoutineResponse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { cancelPreparation, prepareLesson, wasInterrupted } from "../today/preparation.ts";
import { directionsWith, view } from "./direction.test-data.ts";
import { resetDirectionRun, startResearch } from "./direction-run.ts";
import { TodayDirectionLine } from "./TodayDirectionLine.tsx";

let root: Root;
let host: HTMLElement;
let visit = 0;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => {
    resetDirectionRun();
    cancelPreparation();
  });
  act(() => root.unmount());
  host.remove();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

async function render({ directions = directionsWith(), days = 0, done = 0 }: { directions?: DirectionsResponse; days?: number; done?: number }) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const routine: RoutineResponse = { revision: null, issue: null, routine: { version: 1, slack: 0, closedWeek: null, days: days ? [{ weekday: 1, cue: null, time: null, minutes: 30 }] : [] } };
  client.setQueryData(queryKeys.directions, directions);
  client.setQueryData(queryKeys.routine, routine);
  client.setQueryData(queryKeys.overview, { courses: [{ id: "sd", done }] } as OverviewResponse);
  await act(async () => root.render(<LanguageContext value="pt"><QueryClientProvider key={++visit} client={client}><TodayDirectionLine /></QueryClientProvider></LanguageContext>));
  return client;
}

describe("linha do Rumo em Agora", () => {
  it("não aparece sem nada a dizer", async () => {
    await render({});
    expect(host.textContent).toBe("");
  });

  it("avisa a pesquisa em curso", async () => {
    const client = await render({ done: 1 });
    await act(async () => void startResearch(view().brief, null, client));
    expect(host.textContent).toBe("Pesquisando seu rumo…");
  });

  it("leva a escolher as direções prontas", async () => {
    await render({ directions: directionsWith({ latest: view() }), done: 1 });
    expect(host.textContent).toBe("Suas direções estão prontas. Escolher");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("#/rumo");
  });

  it("oferece os dias de estudo depois da primeira aula, até haver rotina", async () => {
    await render({ done: 1 });
    expect(host.textContent).toBe("Combinar os dias de estudo");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("#/rumo?semana");
    await render({ done: 1, days: 1 });
    expect(host.textContent).toBe("");
  });
});

describe("escrita da aula cortada", () => {
  const lesson = { lessonRef: { courseId: "sd", lessonId: "02-filas" }, title: "Filas", courseTitle: "Sistemas" };

  it("fica marcada enquanto a escrita não termina e some ao cancelar", async () => {
    await act(async () => void prepareLesson(lesson, new QueryClient()));
    // Escrevendo nesta página não é interrupção.
    expect(wasInterrupted(lesson.lessonRef)).toBe(false);
    expect(sessionStorage.getItem("tino.aula-em-escrita")).toBe("sd/02-filas");
    await act(async () => cancelPreparation());
    expect(sessionStorage.getItem("tino.aula-em-escrita")).toBeNull();
  });

  it("depois de recarregar, a marca vale só para aquela aula", () => {
    sessionStorage.setItem("tino.aula-em-escrita", "sd/02-filas");
    expect(wasInterrupted(lesson.lessonRef)).toBe(true);
    expect(wasInterrupted({ courseId: "sd", lessonId: "03-cache" })).toBe(false);
  });
});
