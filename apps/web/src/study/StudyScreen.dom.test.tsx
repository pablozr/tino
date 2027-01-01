// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BoardResponse, Calibration, OverviewCourse, RecurringMistake, TodayResponse, Trail } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { startTurn } from "../tutor/chat-stream.ts";
import { keepDraft, resetDrafts } from "../tutor/draftStore.ts";
import { StudyScreen } from "./StudyScreen.tsx";

const chat = vi.hoisted(() => ({ turn: undefined as unknown, send: vi.fn(), retry: vi.fn(), stop: vi.fn(), answer: vi.fn() }));
vi.mock("../tutor/useChat.ts", () => ({ useChat: () => chat }));

const lesson = (id: string, title: string) => ({ id, title, summary: "s", minutes: 10, hasCheck: false, written: true as const });

const course: OverviewCourse = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "Entender.",
  lessons: [lesson("01-intro", "Introdução")],
  planned: [{ id: "02-filas", title: "Filas" }],
  total: 2,
  done: 1,
  completed: ["01-intro"],
  next: null,
  archived: false,
  lastActivityAt: null,
};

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
const [intro, queues] = trail.units as [Trail["units"][number], Trail["units"][number]];
const locked = (unit: Trail["units"][number]) => ({ ...unit, nodes: unit.nodes.map((node) => ({ ...node, state: "trancado" as const })) });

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

const mistakes: RecurringMistake[] = [
  { id: "ordem", label: "acredita que a rede preserva a ordem", count: 3, lastAt: "2026-12-01T10:00:00.000Z", lessons: [{ courseId: "sd", lessonId: "01-intro" }] },
];
const calibration: Calibration = {
  levels: [{ confidence: "certeza", graded: 4, right: 1 }],
  overconfident: [{ concept: "latencia", count: 2 }],
};
const board = {
  inbox: [],
  pending: 1,
  lanes: [
    {
      courseId: "sd",
      title: "Sistemas distribuídos",
      columns: {
        saved: [{ id: "saved:2026-12-12-kafka", kind: "saved", title: "Artigo sobre Kafka", saved: { id: "2026-12-12-kafka", kind: "note", url: null, savedAt: "2026-12-12T10:00:00.000Z" } }],
        todo: [],
        week: [],
        done: [],
      },
    },
  ],
} as unknown as BoardResponse;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  localStorage.clear();
  resetDrafts();
  chat.turn = undefined;
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

type Options = {
  trail?: Trail | null;
  course?: Partial<OverviewCourse>;
  courseId?: string;
  lesson?: string;
  entries?: { at: string; role: "user"; text: string }[] | null;
  withReview?: boolean;
  insights?: boolean;
  withSaved?: boolean;
  language?: "pt" | "en";
};

function newClient(options: Options = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, retryOnMount: false } } });
  client.setQueryData(queryKeys.overview, { courses: [{ ...course, ...options.course }] });
  if (options.trail !== null) client.setQueryData([...queryKeys.trail, "sd"], options.trail ?? trail);
  if (options.entries !== null) client.setQueryData([...queryKeys.conversation, "sd"], { entries: options.entries ?? [] });
  if (options.insights) {
    client.setQueryData([...queryKeys.mistakes, "sd"], { mistakes });
    client.setQueryData([...queryKeys.calibration, "sd"], calibration);
  }
  if (options.withReview) client.setQueryData(queryKeys.today, today);
  if (options.withSaved) client.setQueryData(queryKeys.board, board);
  return client;
}

let renders = 0;
/** Cada chamada monta a tela de novo, como quem acaba de abrir. */
function render(options: Options = {}, client = newClient(options)) {
  act(() =>
    root.render(
      <QueryClientProvider key={++renders} client={client}>
        <LanguageContext.Provider value={options.language ?? "pt"}>
          <StudyScreen courseId={options.courseId ?? "sd"} lesson={options.lesson} />
        </LanguageContext.Provider>
      </QueryClientProvider>,
    ),
  );
}

const fail = (client: QueryClient, key: readonly string[]) => client.prefetchQuery({ queryKey: [...key, "sd"], queryFn: () => Promise.reject(new Error("500")) });
const button = (label: string) => [...host.querySelectorAll("button")].find((item) => item.textContent === label)!;
const click = (element: HTMLElement) => act(() => element.click());
const stop = (title: string) => [...host.querySelectorAll<HTMLButtonElement>("ol h2 button")].find((item) => item.textContent?.includes(title))!;
const openUnit = () => host.querySelector<HTMLButtonElement>('ol h2 button[aria-expanded="true"]');
const detail = () => document.getElementById(openUnit()?.getAttribute("aria-controls") ?? "")!;
const links = () => [...detail().querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);
const message = () => host.querySelector("textarea")!;
const frame = () => host.querySelector<HTMLElement>("[data-chat]")!;

describe("caminho das aulas no Estudo", () => {
  it("abre na aula do próximo passo, com o andamento do estudo", () => {
    render();
    expect(host.querySelector("h1")?.textContent).toBe("Sistemas distribuídos");
    expect(host.textContent).toContain("1 de 2");
    expect(openUnit()).toBe(stop("Filas"));
    expect(stop("Filas").textContent).toContain("Próximo passo");
    expect(stop("Filas").textContent).toContain("planejada");
    expect(stop("Introdução").textContent).toContain("1 para revisar");
    expect(stop("Introdução").textContent).toContain("concluída");
    expect(host.textContent).not.toContain("Montar o mapa");
  });

  it("escolher outra aula troca o detalhe; escolher a aberta fecha", () => {
    render();
    click(stop("Introdução"));
    expect(openUnit()).toBe(stop("Introdução"));
    expect(links()).toEqual([["Abrir a aula", "#/aula/sd/01-intro"]]);
    click(stop("Introdução"));
    expect(openUnit()).toBeNull();
  });

  it("diz o estado de cada conceito e o que falta para destrancar", () => {
    render();
    expect([...detail().querySelectorAll("li")].map((item) => item.textContent)).toEqual(["filaa estudar", "backpressurePrecisa de: filatrancado"]);
  });

  it("pedir a aula escreve o pedido na conversa ao lado, sem enviar nem apagar o rascunho", () => {
    keepDraft("estudo:sd", "Antes disso, uma dúvida");
    render();
    click(button("Conversa"));
    expect(frame().dataset.chat).toBe("closed");
    click(button("Pedir aula"));
    expect(frame().dataset.chat).toBe("open");
    expect(frame().dataset.view).toBe("chat");
    expect(message().value).toBe('Antes disso, uma dúvida\n\nEscreva a aula "Filas" do estudo Sistemas distribuídos');
    expect(document.activeElement).toBe(message());
    expect(chat.send).not.toHaveBeenCalled();
  });

  it("aula trancada e não escrita não oferece ação; escrita continua podendo ser aberta", () => {
    render({ trail: { ...trail, next: { lessonId: "01-intro", nodeId: "latencia" }, units: [intro, locked(queues), { ...locked(queues), lessonId: "03-fim", title: "Fim", written: true }] } });
    click(stop("Filas"));
    expect(detail().querySelector("a, button")).toBeNull();
    click(stop("Fim"));
    expect(links()).toEqual([["Abrir a aula", "#/aula/sd/03-fim"]]);
  });

  it("conceito frágil com revisão pendente hoje leva à revisão, e a aula segue a um clique", () => {
    render({ withReview: true });
    click(stop("Introdução"));
    expect(links()).toEqual([["Revisar", "#/revisao/sd/01-intro"], ["Abrir a aula", "#/aula/sd/01-intro"]]);
  });

  it("sem próximo passo, abre na aula que pede revisão; sem revisão, na primeira", () => {
    const firm = { ...intro, nodes: [intro.nodes[0]!] };
    render({ trail: { ...trail, next: null, units: [firm, { ...queues, nodes: [{ ...queues.nodes[0]!, state: "fragil" }] }] } });
    expect(openUnit()).toBe(stop("Filas"));
    expect(host.textContent).not.toContain("Próximo passo");
    render({ trail: { ...trail, next: null, units: [firm, { ...firm, lessonId: "02-filas", title: "Filas" }] } });
    expect(openUnit()).toBe(stop("Introdução"));
  });

  it("a linha percorrida para no próximo passo e não atravessa aula trancada", () => {
    const walked = () => [...host.querySelectorAll("ol > li")].map((li) => li.hasAttribute("data-walked"));
    render();
    expect(walked()).toEqual([true, false]);
    render({ trail: { ...trail, next: null, units: [intro, locked(queues), { ...locked(queues), lessonId: "03-fim", title: "Fim" }] } });
    expect(walked()).toEqual([false, false, false]);
  });

  it("aula fora do mapa não repete o próprio título como conceito", () => {
    render({ trail: { ...trail, mapped: "none", units: [{ ...queues, nodes: [{ id: "02-filas", label: "Filas", state: "liberado", requires: [], lessonOnly: true }] }] } });
    expect(detail().querySelector("li")).toBeNull();
  });

  it.each([
    ["none", "Este estudo ainda não tem mapa de conceitos."],
    ["partial", "Algumas aulas ainda estão fora do mapa."],
  ] as const)("com mapa %s, explica, oferece montar e ainda mostra o caminho", (mapped, notice) => {
    render({ trail: { ...trail, mapped } });
    expect(host.textContent).toContain(notice);
    expect(button("Montar o mapa")).toBeDefined();
    expect(stop("Introdução")).toBeDefined();
  });

  it("enquanto a trilha carrega, a conversa já funciona", () => {
    render({ trail: null });
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Abrindo a trilha…");
    expect(message()).not.toBeNull();
  });

  it("se a trilha falhar, as aulas continuam acessíveis", async () => {
    const client = newClient({ trail: null });
    await fail(client, queryKeys.trail);
    render({}, client);
    expect(host.textContent).toContain("Não foi possível abrir a trilha.");
    expect(button("Tentar de novo")).toBeDefined();
    expect(host.querySelector('a[href="#/aula/sd/01-intro"]')?.textContent).toContain("Introdução");
    expect(host.textContent).toContain("planejada");
  });
});

describe("conversa do estudo ao lado", () => {
  const entries = [{ at: "2026-12-11T10:00:00.000Z", role: "user" as const, text: "Explique a aula 2" }];

  it("mostra a abertura na conversa vazia e as mensagens quando existem", () => {
    render();
    expect(host.textContent).toContain("Esta é a conversa do estudo.");
    expect(message().placeholder).toBe("Pergunte sobre as aulas ou peça a próxima");
    render({ entries });
    expect(host.textContent).toContain("Explique a aula 2");
    expect(host.textContent).not.toContain("Esta é a conversa do estudo.");
  });

  it("recolhe, lembra a escolha e não desmonta a caixa", () => {
    render();
    const box = message();
    expect(button("Conversa").getAttribute("aria-expanded")).toBe("true");
    click(button("Conversa"));
    expect(button("Conversa").getAttribute("aria-expanded")).toBe("false");
    expect(message()).toBe(box);
    act(() => root.unmount());
    root = createRoot(host);
    render();
    expect(frame().dataset.chat).toBe("closed");
  });

  it("recolhida, avisa que o orientador está respondendo", () => {
    chat.turn = startTurn("E agora?", 1, Date.now());
    render({ entries });
    expect(button("Conversa")).toBeDefined();
    click(button("Conversa"));
    expect(button("Conversa · respondendo")).toBeDefined();
  });

  it("em janela estreita, alterna entre as aulas e a conversa", () => {
    render();
    const choices = host.querySelector('[role="group"][aria-label="Mostrar"]')!;
    const [path, talk] = [...choices.querySelectorAll("button")] as [HTMLButtonElement, HTMLButtonElement];
    expect([path.textContent, talk.textContent]).toEqual(["Aulas", "Conversa"]);
    expect(path.getAttribute("aria-pressed")).toBe("true");
    expect(frame().dataset.view).toBe("path");
    click(talk);
    expect(talk.getAttribute("aria-pressed")).toBe("true");
    expect(frame().dataset.view).toBe("chat");
  });

  it("vindo de uma aula, abre a conversa com a aula em foco, mesmo se estava recolhida", () => {
    localStorage.setItem("tino.study.chat", "closed");
    render({ lesson: "01-intro" });
    expect(frame().dataset.chat).toBe("open");
    expect(frame().dataset.view).toBe("chat");
    expect([...host.querySelectorAll("[class*='chip'] span[lang]")].map((chip) => chip.textContent)).toEqual(["Introdução"]);
    expect(host.textContent?.split("Com base em")).toHaveLength(2);
    expect(document.activeElement).toBe(message());
  });

  it("sem aula em foco, não puxa o cursor para a caixa", () => {
    render();
    expect(document.activeElement).not.toBe(message());
  });

  it("se a conversa falhar, o caminho continua de pé", async () => {
    const client = newClient({ entries: null });
    await fail(client, queryKeys.conversation);
    render({}, client);
    expect(host.textContent).toContain("Não foi possível abrir a conversa.");
    expect(stop("Introdução")).toBeDefined();
  });
});

describe("foco do estudo", () => {
  const focused = (id: string): TodayResponse => ({ ...today, andamento: { ...today.andamento, course: { id, title: "x", done: 0, total: 3 } } });
  function open(id: string, changes: Partial<OverviewCourse> = {}) {
    const options = { course: changes };
    const client = newClient(options);
    client.setQueryData(queryKeys.today, focused(id));
    render(options, client);
  }

  it("fora do foco, oferece definir; definido, diz que está em foco e não perde o foco do teclado", async () => {
    const calls: unknown[] = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        calls.push([url.replace(/^https?:\/\/[^/]+/, ""), JSON.parse(String(init.body))]);
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return url.endsWith("/api/today") ? Promise.resolve(Response.json(focused("sd"))) : new Promise(() => {});
    });
    open("outro");
    expect(host.textContent).not.toContain("Em foco");
    button("Definir como foco").focus();
    click(button("Definir como foco"));
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe("Em foco"));
    expect(calls).toEqual([["/api/focus", { courseId: "sd" }]]);
    expect(button("Definir como foco")).toBeUndefined();
  });

  it("se não der, diz o motivo e mantém o botão", async () => {
    vi.stubGlobal("fetch", (_url: string, init?: RequestInit) =>
      init?.method === "PUT" ? Promise.resolve(Response.json({ error: { code: "conflict", message: "O plano tem um erro." } }, { status: 409 })) : new Promise(() => {}),
    );
    open("outro");
    click(button("Definir como foco"));
    await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toBe("O plano tem um erro."));
    expect(button("Definir como foco")).toBeDefined();
  });

  it("arquivado ou terminado não oferece o foco", () => {
    open("outro", { archived: true });
    expect(button("Definir como foco")).toBeUndefined();
    open("outro", { done: 2, total: 2 });
    expect(button("Definir como foco")).toBeUndefined();
  });
});

describe("como estou indo e guardados", () => {
  it("ficam recolhidos no próprio estudo", () => {
    render({ insights: true, withSaved: true });
    const [insights, saved] = [...host.querySelectorAll("details")];
    expect(insights?.open).toBe(false);
    expect(insights?.querySelector("summary")?.textContent).toBe("Como estou indo");
    expect(insights?.textContent).toContain("acredita que a rede preserva a ordem");
    expect(insights?.querySelector('a[href="#/aula/sd/01-intro"]')?.textContent).toBe("Introdução");
    expect(insights?.textContent).toContain("acerta 25% (1 de 4)");
    expect(insights?.textContent).toContain("latência2 vezes");
    expect(saved?.open).toBe(false);
    expect(saved?.querySelector("summary")?.textContent).toBe("1 guardado");
    expect(saved?.querySelector("a")?.getAttribute("href")).toBe("#/orientador?ask=guardado&saved=2026-12-12-kafka");
  });

  it("somem quando não há dados", () => {
    render();
    expect(host.querySelector("details")).toBeNull();
  });
});

describe("estudo sem dados", () => {
  it("curso que não está na visão geral: estudo não encontrado", () => {
    render({ courseId: "outro" });
    expect(host.textContent).toContain("Estudo não encontrado.");
    expect(host.querySelector('a[href="#/hoje"]')?.textContent).toBe("Voltar a Agora");
  });

  it("sem aulas no plano, não fala em mapa", () => {
    render({ course: { lessons: [], planned: [], total: 0, done: 0 }, trail: { ...trail, mapped: "none", next: null, units: [] } });
    expect(host.textContent).toContain("Ainda não há aulas no plano.");
    expect(host.textContent).not.toContain("mapa");
  });

  it("enquanto carrega, não mostra o id do curso", () => {
    render({ courseId: "curso-sem-nome" }, new QueryClient());
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Abrindo o estudo…");
    expect(host.textContent).not.toContain("curso-sem-nome");
  });

  it("em inglês, traduz a tela", () => {
    render({ language: "en", insights: true, withSaved: true });
    for (const text of ["1 of 2", "Lessons", "Chat", "Next step", "planned", "completed", "How I'm doing", "1 saved item", "This is the course conversation."]) {
      expect(host.textContent).toContain(text);
    }
    expect(message().placeholder).toBe("Ask about the lessons or request the next one");
    render({ language: "en", courseId: "outro" });
    expect(host.textContent).toContain("Course not found.");
    render({ language: "en" }, new QueryClient());
    expect(host.textContent).toContain("Opening the course…");
  });
});
