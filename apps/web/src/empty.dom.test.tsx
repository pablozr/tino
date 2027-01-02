// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "./api/query-keys.ts";
import { directionsWith } from "./direction/direction.test-data.ts";
import { DirectionScreen } from "./direction/DirectionScreen.tsx";
import { Sidebar } from "./layout/Sidebar.tsx";
import { ReviewScreen } from "./review/ReviewScreen.tsx";
import { StudyScreen } from "./study/StudyScreen.tsx";
import { ModelPicker } from "./tutor/ModelPicker.tsx";
import * as scroll from "./tutor/follow-scroll.ts";
import * as chatTurns from "./tutor/chat-turns.ts";
import { TutorScreen } from "./tutor/TutorScreen.tsx";

let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, retryOnMount: false } } });
  client.setQueryData(queryKeys.overview, { tutor: { lastApiKeySource: "oauth" }, courses: [], todayRemaining: 0, boardPending: 0 });
  client.setQueryData(queryKeys.today, {
    session: null, needsInterview: true,
    andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  });
  client.setQueryData(queryKeys.board, { inbox: [], lanes: [], pending: 0 });
  client.setQueryData(queryKeys.directions, directionsWith());
  client.setQueryData(queryKeys.routine, { routine: { version: 1, days: [], slack: 0, closedWeek: null }, revision: null, issue: null });
});

afterEach(() => {
  act(() => root.unmount());
  client.clear();
  document.body.replaceChildren();
  vi.restoreAllMocks();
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
  render(<Sidebar connected onSearch={() => {}} />);
  expect(document.body.textContent).toContain("escolhe um assunto");
  checkLink("Criar estudo", "#/orientador");
});

it("com todos arquivados mantém acesso à lista", () => {
  client.setQueryData(queryKeys.overview, { courses: [{ id: "sd", title: "Filas", archived: true, lastActivityAt: null, lessons: [], planned: [], total: 0, done: 0 }] });
  render(<Sidebar connected onSearch={() => {}} />);
  expect(document.body.textContent).toContain("Todos os seus estudos estão arquivados");
  expect(document.querySelector("summary")?.textContent).toContain("Arquivados");
  checkLink("Criar estudo", "#/orientador");
});

// Sem nada criado, Rumo mostra só a Direção: um curso traz os demais blocos.
const withCourse = () => client.setQueryData(queryKeys.overview, { courses: [{ id: "sd", title: "Filas", archived: false, lastActivityAt: null, lessons: [], planned: [], total: 0, done: 0 }] });

it("explica o histórico sem sessões, no fim de Rumo", () => {
  withCourse();
  render(<DirectionScreen />);
  expect(document.body.textContent).toContain("Nenhuma sessão registrada");
  checkLink("Planejar uma sessão", "#/orientador");
});

it("sem nada guardado oferece guardar", () => {
  withCourse();
  render(<DirectionScreen />);
  expect(document.body.textContent).toContain("Nada guardado");
  expect(document.querySelector('[aria-keyshortcuts="G"]')).not.toBeNull();
});

it("sem revisão da aula explica quando os cartões aparecem", () => {
  render(<ReviewScreen courseId="sd" lessonId="01-intro" />);
  expect(document.body.textContent).toContain("dia de rever a aula");
  checkLink("Voltar a Agora", "#/hoje");
});

function focusMessage(label: string) {
  const action = Array.from(document.querySelectorAll("button")).find((button) => button.textContent === label);
  expect(action).toBeDefined();
  action?.focus();
  act(() => action?.click());
  expect(document.activeElement).toBe(document.querySelector("textarea"));
}

it.each([true, false])("conversa nova orienta e leva à mensagem (perfil %s)", (profileExists) => {
  client.setQueryData(queryKeys.overview, { profileExists, courses: [], tutor: { lastApiKeySource: "oauth" } });
  client.setQueryData(queryKeys.today, { andamento: { course: null } });
  client.setQueryData(queryKeys.conversation, { entries: [] });
  render(<TutorScreen ask={undefined} draft="Meu rascunho" saved={undefined} />);
  expect(document.body.textContent).toContain(profileExists ? "ainda não enviou" : "Antes da primeira sessão");
  focusMessage("Escrever mensagem");
  expect(document.querySelector("textarea")?.value).toBe("Meu rascunho");
});

it("um pedido pronto vai para a caixa, com o foco, sem enviar", () => {
  const send = vi.spyOn(chatTurns, "sendTurn").mockResolvedValue(undefined);
  client.setQueryData(queryKeys.overview, { profileExists: true, courses: [], tutor: { lastApiKeySource: "oauth" } });
  client.setQueryData(queryKeys.today, { andamento: { course: null } });
  client.setQueryData(queryKeys.conversation, { entries: [] });
  render(<TutorScreen ask={undefined} draft={undefined} saved={undefined} />);
  act(() => Array.from(document.querySelectorAll("button")).find((button) => button.textContent === "O que eu estudo hoje?")?.click());
  expect(document.activeElement).toBe(document.querySelector("textarea"));
  expect(document.querySelector("textarea")?.value).toBe("O que eu estudo hoje?");
  expect(send).not.toHaveBeenCalled();
});

it.each(["guardado", undefined])("conversa vazia mantém o aviso de guardado no topo (ask=%s)", (ask) => {
  const follow = vi.spyOn(scroll, "createFollower");
  const send = vi.spyOn(chatTurns, "sendTurn").mockResolvedValue(undefined);
  client.setQueryData(queryKeys.conversation, { entries: [] });
  render(<TutorScreen ask={ask} draft={undefined} saved="2026-12-12-exemplo" />);
  expect(follow).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  checkLink("Ver guardados", "#/rumo");
});

it("guardado ausente oferece Rumo sem enviar a pergunta", () => {
  const send = vi.spyOn(chatTurns, "sendTurn").mockResolvedValue(undefined);
  const follow = vi.spyOn(scroll, "createFollower");
  client.setQueryData(queryKeys.conversation, { entries: [{ role: "user", text: "Olá", at: "2026-12-11T10:00:00.000Z" }] });
  render(<TutorScreen ask="guardado" draft={undefined} saved="2026-11-16-ownership-em-rust" />);
  expect(send).not.toHaveBeenCalled();
  expect(follow).toHaveBeenCalled();
  expect(document.body.textContent).toContain("não está mais entre os guardados");
  checkLink("Ver guardados", "#/rumo");
});

it("espera a consulta do quadro e pergunta só uma vez pelo guardado confirmado", async () => {
  const send = vi.spyOn(chatTurns, "sendTurn").mockResolvedValue(undefined);
  vi.spyOn(history, "replaceState").mockImplementation(() => {});
  const id = "2026-11-16-ownership-em-rust";
  const card = { id: "saved:" + id, title: "Rust", saved: { id, kind: "note", savedAt: "2026-11-16T12:00:00Z" } };
  const board = { inbox: [card], lanes: [], pending: 1 };
  client.setQueryData(queryKeys.conversation, { entries: [] });
  client.setQueryData(queryKeys.board, board);
  const pending = Promise.withResolvers<typeof board>();
  const refresh = client.fetchQuery({ queryKey: queryKeys.board, staleTime: 0, queryFn: () => pending.promise });
  const open = () => render(<TutorScreen ask="guardado" draft={undefined} saved={id} />);
  open();
  expect(send).not.toHaveBeenCalled();
  await act(async () => {
    pending.resolve(board);
    await refresh;
  });
  open();
  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.calls[0]?.slice(2, 5)).toEqual(["Quero decidir o que fazer com este guardado.", { savedId: id }, 0]);
  open();
  expect(send).toHaveBeenCalledOnce();
});

it("estudo sem aulas e sem mensagens oferece escrever no próprio estudo", () => {
  client.setQueryData(queryKeys.overview, { courses: [{ id: "sd", title: "Filas", lessons: [], planned: [], total: 0, done: 0 }] });
  client.setQueryData([...queryKeys.conversation, "sd"], { entries: [] });
  render(<StudyScreen courseId="sd" lesson={undefined} />);
  expect(document.body.textContent).toContain("Ainda não há mensagens aqui");
  expect(document.body.textContent).toContain("Ainda não há aulas");
  focusMessage("Escrever pedido");
  focusMessage("Escrever mensagem");
});

it("estudo ausente tem saída", () => {
  render(<StudyScreen courseId="sd" lesson={undefined} />);
  expect(document.body.textContent).toContain("Estudo não encontrado");
  checkLink("Voltar a Agora", "#/hoje");
});

it("catálogo vazio não fica carregando", () => {
  client.setQueryData(queryKeys.engines, { engines: [] });
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  render(<ModelPicker initialOpen />);
  expect(document.body.textContent).not.toContain("Carregando os modelos");
  checkLink("Configurar provedores", "#/configuracoes");
  expect(document.activeElement?.textContent).toBe("Configurar provedores");
});
