// @vitest-environment happy-dom
// A linha de Agora sobre o Rumo.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DirectionsResponse, OverviewResponse, RoutineResponse, TodayResponse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { localDate } from "../today/format.ts";
import { chosenView, closedView, directionsWith, trialClosing, view } from "./direction.test-data.ts";
import { reloadDirectionRun, resetDirectionRun, startChoice, startResearch } from "./direction-run.ts";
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
  await act(async () => resetDirectionRun());
  act(() => root.unmount());
  host.remove();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function render({ directions = directionsWith(), days = 0, done = 0, openRequest = null }: { directions?: DirectionsResponse; days?: number; done?: number; openRequest?: TodayResponse["openRequest"] }) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const routine: RoutineResponse = { revision: null, issue: null, routine: { version: 1, slack: 0, closedWeek: null, days: days ? [{ weekday: 1, cue: null, time: null, minutes: 30 }] : [] } };
  client.setQueryData(queryKeys.directions, directions);
  client.setQueryData(queryKeys.routine, routine);
  client.setQueryData(queryKeys.overview, { courses: [{ id: "sd", done }] } as OverviewResponse);
  client.setQueryData(queryKeys.today, { openRequest } as TodayResponse);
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

  it("avisa o estudo sendo criado, e leva a retomar o que parou antes de existir", async () => {
    const client = await render({ directions: directionsWith({ latest: view() }) });
    await act(async () => void startChoice({ name: view().name, directionId: "avaliar", title: "Avaliar agentes" }, client));
    expect(host.textContent).toBe("Criando o estudo e o plano de “Avaliar agentes”.");
    await act(async () => resetDirectionRun());
    const halfway = chosenView({ steps: { course: false, focus: false, firstLesson: null } });
    await render({ directions: directionsWith({ latest: halfway, current: halfway }), done: 1 });
    expect(host.textContent).toBe("O estudo do teste não terminou de ser criado. Retomar");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("#/rumo");
  });

  it("escolha que falhou também se retoma", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
    const client = await render({ directions: directionsWith({ latest: view() }) });
    await act(async () => startChoice({ name: view().name, directionId: "avaliar", title: "Avaliar agentes" }, client));
    expect(host.textContent).toBe("O estudo do teste não terminou de ser criado. Retomar");
  });

  it("oferece os dias de estudo depois da primeira aula, até haver rotina", async () => {
    await render({ done: 1 });
    expect(host.textContent).toBe("Combinar os dias de estudo");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("#/rumo?semana");
    await render({ done: 1, days: 1 });
    expect(host.textContent).toBe("");
  });

  it("com o teste por fechar, a semana espera a decisão", async () => {
    const ended = chosenView({ trialClosing: trialClosing() });
    await render({ directions: directionsWith({ latest: ended, current: ended }), done: 1 });
    expect(host.textContent).toBe("");
  });
});

describe("o que ficou aberto", () => {
  const inflation = { date: "2026-12-10", text: "Quero entender\ninflação" };

  it("pesquisa interrompida por fechar o Tino vem antes do resto", async () => {
    const client = await render({ done: 1, openRequest: inflation });
    await act(async () => void startResearch(view().brief, null, client));
    await act(async () => reloadDirectionRun());
    await render({ done: 1, openRequest: inflation });
    expect(host.textContent).toBe("A pesquisa do seu rumo parou antes do fim. Retomar");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("#/rumo");
  });

  it("pesquisa que falhou também se retoma", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
    const client = await render({});
    await act(async () => startResearch(view().brief, null, client));
    expect(host.textContent).toContain("A pesquisa do seu rumo parou antes do fim.");
  });

  it.each([["adjust", "Você decidiu ajustar sua direção. Seguir em Rumo"], ["switch", "Você decidiu trocar de direção. Seguir em Rumo"]] as const)("decisão por concluir: %s", async (outcome, line) => {
    await render({ directions: directionsWith({ latest: closedView(outcome), current: closedView(outcome) }), openRequest: inflation });
    expect(host.textContent).toBe(line);
    // Pesquisou de novo: falta escolher.
    await render({ directions: directionsWith({ latest: view({ name: "2026-12-22-avaliar" }), current: closedView(outcome) }) });
    expect(host.textContent).toBe("Suas direções estão prontas. Escolher");
  });

  it("pedido de outro dia volta para a caixa da conversa; o de hoje só abre a conversa", async () => {
    await render({ done: 1, openRequest: inflation });
    expect(host.textContent).toBe("Na Conversa, ficou em aberto: “Quero entender inflação”. Retomar Dispensar");
    expect(host.querySelector("a")?.getAttribute("href")).toContain("#/orientador?draft=Quero+entender");
    await render({ openRequest: { ...inflation, date: localDate(new Date()) } });
    expect(host.querySelector("a")?.getAttribute("href")).toBe("#/orientador");
  });

  it("dispensado, dá lugar ao próximo e só um pedido novo volta", async () => {
    await render({ done: 1, openRequest: inflation });
    await act(async () => host.querySelector("button")!.click());
    expect(host.textContent).toBe("Combinar os dias de estudo");
    await render({ openRequest: inflation });
    expect(host.textContent).toBe("");
    await render({ openRequest: { date: "2026-12-11", text: "x".repeat(200) } });
    expect(host.querySelector("span")?.textContent).toHaveLength(81);
  });
});
