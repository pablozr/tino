// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "./api/query-keys.ts";
import { BoardScreen } from "./board/BoardScreen.tsx";
import { Sidebar } from "./layout/Sidebar.tsx";
import { ReviewScreen } from "./review/ReviewScreen.tsx";
import { TodayScreen } from "./today/TodayScreen.tsx";
import { TrailScreen } from "./trail/TrailScreen.tsx";

let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, retryOnMount: false } } });
  client.setQueryData(queryKeys.overview, { courses: [], todayRemaining: 0, boardPending: 0 });
  client.setQueryData(queryKeys.today, {
    session: null, needsInterview: true,
    andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  });
  client.setQueryData(queryKeys.board, { inbox: [], lanes: [], pending: 0 });
});

afterEach(() => {
  act(() => root.unmount());
  client.clear();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function render(view: ReactNode) {
  act(() => root.render(<QueryClientProvider client={client}>{view}</QueryClientProvider>));
}

function checkLink(text: string, href: string) {
  const link = Array.from(document.links).find((a) => a.textContent === text);
  expect(link?.getAttribute("href")).toBe(href);
}

it("sem estudos oferece criar um", () => {
  render(<Sidebar connected />);
  expect(document.body.textContent).toContain("escolhe um assunto");
  checkLink("Criar estudo", "#/orientador");
});

it("com todos arquivados mantém acesso à lista", () => {
  client.setQueryData(queryKeys.overview, { courses: [{ id: "sd", title: "Filas", archived: true, lastActivityAt: null, lessons: [], planned: [], total: 0, done: 0 }] });
  render(<Sidebar connected />);
  expect(document.body.textContent).toContain("Todos os seus estudos estão arquivados");
  expect(document.querySelector("summary")?.textContent).toContain("Arquivados");
  checkLink("Criar estudo", "#/orientador");
});

it("explica o histórico sem sessões e mantém a ação do primeiro estudo", () => {
  render(<TodayScreen />);
  expect(document.body.textContent).toContain("Nenhuma sessão registrada");
  expect(document.body.textContent).toContain("Criar meu primeiro estudo");
  checkLink("Planejar uma sessão", "#/orientador");
});

it("sem cartões no quadro oferece planejar ou guardar", () => {
  render(<BoardScreen />);
  expect(document.body.textContent).toContain("Ainda não há cartões");
  expect(document.querySelector('[aria-keyshortcuts="G"]')).not.toBeNull();
  checkLink("Planejar um estudo", "#/orientador");
});

it("sem revisão da aula explica quando os cartões aparecem", () => {
  render(<ReviewScreen courseId="sd" lessonId="01-intro" />);
  expect(document.body.textContent).toContain("dia de rever a aula");
  checkLink("Voltar ao Hoje", "#/hoje");
});

it("sem o curso da trilha oferece voltar ao Hoje", async () => {
  await client.prefetchQuery({ queryKey: [...queryKeys.trail, "sd"], queryFn: () => Promise.reject(new Error("404")) });
  render(<TrailScreen courseId="sd" />);
  expect(document.body.textContent).toContain("Este estudo não foi encontrado");
  checkLink("Voltar ao Hoje", "#/hoje");
});
