// @vitest-environment happy-dom
// A tela Rumo: o que sai do computador só sai com clique, e cada passo da escolha pode ser retomado.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Board, DirectionsResponse, OverviewResponse, PreparationResponse, RoutineResponse, TodayResponse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeSerious, installFakeCanvas } from "../a11y-check.ts";
import { LanguageContext, locales } from "../language/language.ts";
import { resetPreparation } from "../today/preparation.ts";
import { chosenView, closedView, directionsWith, source, trialClosing, view } from "./direction.test-data.ts";
import { reloadDirectionRun, resetDirectionRun } from "./direction-run.ts";
import { DirectionScreen } from "./DirectionScreen.tsx";
import { parseMinutes } from "./format.ts";

const course = (id: string, title: string): OverviewResponse["courses"][number] => ({
  id, title, goal: "", lessons: [], planned: [], total: 5, done: 1, completed: [], next: null, archived: false, lastActivityAt: null,
});
const overview: OverviewResponse = {
  profileExists: true,
  courses: [course("sd", "Sistemas distribuídos"), course("ingles", "Inglês técnico")],
  todayRemaining: 0,
  boardPending: 0,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};
const today: TodayResponse = {
  session: null,
  needsInterview: false,
  andamento: { plan: null, course: { id: "sd", title: "Sistemas distribuídos", done: 1, total: 5 }, last14: [true], sessions14: 1, streakNote: null, trail: null },
  nextStep: { now: { kind: "choose_direction", minutes: null, reason: { code: "no_focus" } }, then: null },
};
const savedCard = (id: string, title: string): Board["inbox"][number] => ({
  id: `saved:${id}`, kind: "saved", title, minutes: null, lessonRef: null, scheduledFor: null, completedAt: null, result: null,
  saved: { id, kind: "note", url: null, savedAt: "2026-12-10T10:00:00.000Z" },
});
const noRoutine = (): RoutineResponse => ({ routine: { version: 1, days: [], slack: 0, closedWeek: null }, revision: null, issue: null });

let root: Root;
let host: HTMLElement;
let directions: DirectionsResponse;
let routine: RoutineResponse;
let board: Board;
let studies: OverviewResponse;
let day: TodayResponse;
let preparation: PreparationResponse["preparation"];
let calls: { method: string; path: string; body: unknown; signal: AbortSignal | null | undefined }[];
let answer: (path: string) => Promise<Response> | Response;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  installFakeCanvas();
  location.hash = "#/rumo";
  calls = [];
  directions = directionsWith();
  routine = noRoutine();
  board = { pending: 0, inbox: [], lanes: [] };
  studies = overview;
  day = today;
  preparation = null;
  answer = () => new Response(null, { status: 204 });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace(/^https?:\/\/[^/]+/, "");
    const method = init?.method ?? "GET";
    if (method === "GET") {
      const reads: Record<string, unknown> = { "/api/directions": directions, "/api/routine": routine, "/api/board": board, "/api/overview": studies, "/api/today": day, "/api/preparation": { preparation } };
      return path in reads ? Response.json(reads[path]) : new Response(null, { status: 404 });
    }
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : null, signal: init?.signal });
    return answer(path);
  });
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => {
    resetDirectionRun();
    resetPreparation();
  });
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
async function open(language: "pt" | "en" = "pt") {
  document.documentElement.lang = locales[language];
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  await act(async () => root.render(<LanguageContext value={language}><QueryClientProvider client={client}><DirectionScreen /></QueryClientProvider></LanguageContext>));
  await settle();
}
const button = (name: string) => [...host.querySelectorAll("button")].find((item) => item.textContent?.trim().startsWith(name));
async function click(name: string) {
  const found = button(name);
  expect(found, `botão "${name}"`).toBeDefined();
  found?.focus();
  await act(async () => found?.click());
  await settle();
}
const primary = () => [...host.querySelectorAll("button[class*='primary']")].map((item) => item.textContent?.trim());
const field = (label: string) => {
  const found = [...host.querySelectorAll("label")].find((item) => item.textContent?.startsWith(label));
  expect(found, `campo "${label}"`).toBeDefined();
  return (found?.control ?? document.getElementById(found?.htmlFor ?? "")) as HTMLInputElement | HTMLTextAreaElement;
};
async function type(label: string, value: string) {
  const target = field(label);
  const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const posts = (path: string) => calls.filter((call) => call.path === path);
async function answerAll(time = "90") {
  await click("Descobrir meu rumo");
  await type("O que você faz", "Programo sistemas.");
  await click("Continuar");
  await type("O que precisa estar diferente", "Decidir arquitetura.");
  await click("Continuar");
  await type("O que pesa mais", "Trabalho remoto.");
  await click("Continuar");
  await type("Quanto tempo cabe", time);
  await click("Continuar");
}

it.each([
  ["90", 90], ["90 min", 90], ["90 minutos", 90], ["4 horas", 240], ["4h", 240], ["1,5 hora", 90], ["1.5 hours", 90],
  ["1h30", 90], ["1 h 30 min", 90], ["1 hora e 30 minutos", 90], ["2 hours and 15 minutes", 135],
  ["", null], ["4 ou 5 horas", null], ["1:30", null], ["1h75", null], ["4 dias", null], ["1,5", null], ["-4h", null],
])("lê o tempo escrito (%s)", (text, minutes) => {
  expect(parseMinutes(text)).toBe(minutes);
});

describe("das perguntas à pesquisa", () => {
  it("mostra o perfil como texto, sem as marcas internas", async () => {
    directions = directionsWith({ profile: "Estuda à noite.\n\n<!-- tino:avaliacoes:inicio -->\n## Avaliações\n\n- locks: firme\n<!-- tino:avaliacoes:fim -->" });
    await open();
    await click("Descobrir meu rumo");
    const shown = host.querySelector("details")!;
    expect(shown.textContent).toContain("locks: firme");
    expect(shown.textContent).not.toMatch(/<!--|tino:|##/);
  });

  it("faz quatro perguntas, uma por vez, mostra o que vai sair e só pesquisa com clique", async () => {
    directions = directionsWith({ profile: "Ana trabalha na Acme." });
    await open();
    expect(primary()).toEqual(["Descobrir meu rumo"]);
    await click("Descobrir meu rumo");
    expect(host.textContent).toContain("Pergunta 1 de 4");
    expect(host.textContent).toContain("Ana trabalha na Acme.");
    expect(document.activeElement).toBe(field("O que você faz"));
    expect(host.querySelectorAll("textarea")).toHaveLength(1);
    await click("Continuar");
    expect(host.querySelector("[role='alert']")?.textContent).toContain("Escreva");
    await type("O que você faz", "Programo sistemas.");
    await click("Continuar");
    await type("O que precisa estar diferente", "Decidir arquitetura.");
    await click("Continuar");
    await type("O que pesa mais", "Trabalho remoto.");
    await click("Continuar");
    await type("Quanto tempo cabe", "90");
    await click("Continuar");

    expect(host.textContent).toContain("Vou pesquisar com isto");
    expect(host.textContent).not.toContain("Ana trabalha na Acme.");
    expect(host.textContent).toContain("usa a cota");
    expect(calls).toEqual([]);
    expect(primary()).toEqual(["Pesquisar"]);
    await type("O que você faz", "Programo sistemas de pagamento.");
    await type("Texto de um post", "Um post que só abre com login.");
    answer = () => new Promise(() => {});
    await click("Pesquisar");
    expect(posts("/api/directions/research").map((call) => call.body)).toEqual([
      { review: null, brief: { work: "Programo sistemas de pagamento.", goal: "Decidir arquitetura.", weighs: "Trabalho remoto.", weeklyMinutes: 90, region: null, clue: "Um post que só abre com login." } },
    ]);
    expect(host.querySelector("[role='status']")?.textContent).toContain("Pesquisando");
  });

  it("aceita horas, mostra como entendeu e pesquisa em minutos", async () => {
    await open();
    await answerAll("4 horas");
    expect(host.textContent).toContain("Entendi: 4 h por semana.");
    await type("Quanto tempo cabe", "4");
    expect(host.textContent).not.toContain("Entendi");
    await click("Pesquisar");
    expect(host.querySelector("[role='alert']")?.textContent).toContain("“90 min” ou “4 horas”");
    expect(calls).toEqual([]);
    await type("Quanto tempo cabe", "1h30");
    expect(host.textContent).toContain("Entendi: 1 h 30 min por semana.");
    await click("Pesquisar");
    expect(posts("/api/directions/research")[0]?.body).toMatchObject({ brief: { weeklyMinutes: 90 } });
  });

  it("recusa e-mail no texto que sai", async () => {
    await open();
    await click("Descobrir meu rumo");
    await type("O que você faz", "Sou ana@acme.com");
    await click("Continuar");
    expect(host.querySelector("[role='alert']")?.textContent).toContain("e-mail");
  });

  it("cancelar fecha a conexão e devolve o texto para editar", async () => {
    answer = () => new Promise(() => {});
    await open();
    await answerAll();
    await click("Pesquisar");
    await click("Cancelar");
    expect(posts("/api/directions/research")[0]?.signal?.aborted).toBe(true);
    expect(posts("/api/directions/stop")).toHaveLength(1);
    expect((field("O que você faz") as HTMLTextAreaElement).value).toBe("Programo sistemas.");
  });

  it("a falha mostra o motivo, mantém o rumo anterior e não tenta de novo sozinha", async () => {
    answer = () => Response.json({ error: { code: "upstream_failed", message: "Sem conexão com a internet." } }, { status: 502 });
    await open();
    await answerAll();
    await click("Pesquisar");
    expect(host.querySelector("[role='alert']")?.textContent).toContain("Sem conexão com a internet.");
    expect(host.textContent).toContain("Nada foi gravado");
    expect(posts("/api/directions/research")).toHaveLength(1);
    await click("Tentar de novo");
    expect(posts("/api/directions/research")).toHaveLength(2);
  });

  const { brief } = view();
  const researching = { kind: "research" as const, brief, review: null, state: "running" as const, error: null };

  it("depois de recarregar, a pesquisa que segue no servidor aparece e cancelar a interrompe", async () => {
    directions = directionsWith({ run: researching });
    await open();
    expect(host.querySelector("[role='status']")?.textContent).toContain("Pesquisando");
    answer = () => {
      directions = directionsWith();
      return new Response(null, { status: 204 });
    };
    await click("Cancelar");
    expect(calls.map((call) => call.path)).toEqual(["/api/directions/stop"]);
    expect(primary()).toEqual(["Descobrir meu rumo"]);
  });

  it("depois de recarregar, a falha volta com o motivo e rever o texto traz as respostas enviadas", async () => {
    directions = directionsWith({ run: { ...researching, state: "failed", error: "Sem conexão com a internet." } });
    await open();
    expect(host.querySelector("[role='alert']")?.textContent).toContain("Sem conexão com a internet.");
    answer = () => {
      directions = directionsWith();
      return new Response(null, { status: 204 });
    };
    await click("Rever o texto");
    expect((field("O que você faz") as HTMLTextAreaElement).value).toBe(brief.work);
    expect(posts("/api/directions/dismiss")).toHaveLength(1);
  });

  it("a conexão caiu: mostra a pesquisa que segue no servidor ou o resultado dela, sem dizer que falhou", async () => {
    answer = () => {
      directions = directionsWith({ run: researching });
      return Promise.reject(new TypeError("fetch failed"));
    };
    await open();
    await answerAll();
    await click("Pesquisar");
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(host.querySelector("[role='status']")?.textContent).toContain("Pesquisando");

    resetDirectionRun();
    directions = directionsWith();
    act(() => root.unmount());
    root = createRoot(host);
    answer = () => {
      directions = directionsWith({ latest: view() });
      return Promise.reject(new TypeError("fetch failed"));
    };
    await open();
    await answerAll();
    await click("Pesquisar");
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(primary()).toEqual(["Começar por aqui"]);
  });
});

/** Recarregar: a tela sai, o módulo relê o armazenamento e a tela volta. */
async function reload() {
  act(() => root.unmount());
  reloadDirectionRun();
  root = createRoot(host);
  await open();
}

describe("recarregar no meio da pesquisa", () => {
  it("traz as respostas de volta, avisa e só pesquisa com clique", async () => {
    answer = () => new Promise(() => {});
    await open();
    await answerAll();
    await click("Pesquisar");
    calls = [];
    await reload();
    expect(host.querySelector("[role='alert']")?.textContent).toContain("A pesquisa foi interrompida.");
    expect((field("O que você faz") as HTMLTextAreaElement).value).toBe("Programo sistemas.");
    expect((field("Quanto tempo cabe") as HTMLInputElement).value).toBe("90");
    expect(calls).toEqual([]);
    await click("Pesquisar de novo");
    expect(posts("/api/directions/research")).toHaveLength(1);
  });

  it("com a pesquisa viva no servidor, espera por ela e mostra o resultado em vez das perguntas", async () => {
    answer = () => new Promise(() => {});
    await open();
    await answerAll();
    await click("Pesquisar");
    directions = directionsWith({ run: { kind: "research", brief: view().brief, review: null, state: "running", error: null } });
    await reload();
    expect(host.querySelector("[role='status']")?.textContent).toContain("Pesquisando");
    expect(host.querySelector("textarea")).toBeNull();
    directions = directionsWith({ latest: view() });
    await reload();
    expect(primary()).toEqual(["Começar por aqui"]);
    expect(host.textContent).not.toContain("interrompida");
    expect(sessionStorage.length).toBe(0);
  });

  it("cancelar a pesquisa depois de recarregar devolve as respostas para editar", async () => {
    answer = () => new Promise(() => {});
    await open();
    await answerAll();
    await click("Pesquisar");
    directions = directionsWith({ run: { kind: "research", brief: view().brief, review: null, state: "running", error: null } });
    await reload();
    answer = () => {
      directions = directionsWith();
      return new Response(null, { status: 204 });
    };
    await click("Cancelar");
    expect((field("O que você faz") as HTMLTextAreaElement).value).toBe("Programo sistemas.");
    expect(host.textContent).not.toContain("interrompida");
  });

  it("depois de cancelar o texto, não sobra nada", async () => {
    answer = () => new Promise(() => {});
    await open();
    await answerAll();
    await click("Pesquisar");
    await click("Cancelar");
    await click("Cancelar");
    await reload();
    expect(host.textContent).not.toContain("interrompida");
    expect(localStorage.length).toBe(0);
  });

  it("pesquisa terminada não deixa aviso", async () => {
    await open();
    await answerAll();
    await click("Pesquisar");
    await reload();
    expect(host.textContent).not.toContain("interrompida");
  });

  it.each(["{", JSON.stringify({ brief: { work: 1 }, review: null })])("conteúdo inválido no armazenamento é ignorado: %s", async (stored) => {
    localStorage.setItem("tino.rumo-pesquisa", stored);
    await reload();
    expect(host.textContent).not.toContain("interrompida");
    expect(button("Descobrir meu rumo")).toBeDefined();
    expect(localStorage.length).toBe(0);
  });

  it("sem armazenamento a pesquisa funciona igual", async () => {
    vi.stubGlobal("localStorage", undefined);
    answer = () => new Promise(() => {});
    await open();
    await answerAll();
    await click("Pesquisar");
    expect(posts("/api/directions/research")).toHaveLength(1);
  });
});

describe("recarregar antes de pesquisar", () => {
  it("mantém as respostas no meio das perguntas, sem aviso de interrupção", async () => {
    await open();
    await click("Descobrir meu rumo");
    await type("O que você faz", "Programo sistemas.");
    await click("Continuar");
    await type("O que precisa estar diferente", "Decidir arquitetura.");
    expect(sessionStorage.getItem("tino.draft:rumo")).toContain("Decidir arquitetura.");
    await reload();
    expect(host.textContent).toContain("Pergunta 2 de 4");
    expect((field("O que precisa estar diferente") as HTMLTextAreaElement).value).toBe("Decidir arquitetura.");
    expect(host.textContent).not.toContain("interrompida");
  });

  it("mantém a conferência e o que foi editado nela, sem pesquisar sozinho", async () => {
    await open();
    await answerAll();
    await type("O que você faz", "Programo sistemas de pagamento.");
    await reload();
    expect((field("O que você faz") as HTMLTextAreaElement).value).toBe("Programo sistemas de pagamento.");
    expect(calls).toEqual([]);
  });

  it("apaga o rascunho quando a pesquisa termina", async () => {
    await open();
    await answerAll();
    await click("Pesquisar");
    expect(sessionStorage.length).toBe(0);
  });
});

describe("primeira vez", () => {
  const nothing = () => {
    studies = { ...overview, courses: [] };
    day = { ...today, andamento: { ...today.andamento, course: null, last14: [false], sessions14: 0 } };
  };
  const headings = () => [...host.querySelectorAll("h2")].map((item) => item.textContent);

  it("mostra só a Direção, já na primeira pergunta", async () => {
    nothing();
    await open();
    expect(headings()).toEqual(["Direção"]);
    expect(host.textContent).toContain("Pergunta 1 de 4");
    await click("Cancelar");
    expect(button("Descobrir meu rumo")).toBeDefined();
  });

  it.each([
    ["curso", () => { studies = overview; }],
    ["rotina", () => { routine = { ...noRoutine(), routine: { version: 1, days: [{ weekday: 1, cue: null, time: null, minutes: 30 }], slack: 0, closedWeek: null } }; }],
    ["guardado", () => { board = { pending: 1, inbox: [savedCard("2026-12-10-filas", "Ler sobre filas")], lanes: [] }; }],
  ])("quem já tem %s continua vendo os blocos", async (_name, have) => {
    nothing();
    have();
    await open();
    expect(headings()).toEqual(["Foco atual", "Direção", "Minha semana", "Para decidir"]);
    expect(button("Descobrir meu rumo")).toBeDefined();
  });
});

describe("o resultado", () => {
  it("mostra a posição, os dois lados, as fontes com data, e só um botão em destaque", async () => {
    directions = directionsWith({ latest: view() });
    await open();
    const text = host.textContent ?? "";
    for (const part of ["Avaliar o trabalho de agentes", "A favor", "Contra", "Você já tem", "Falta", "10 dias", "Você acha um problema sozinho.", "Pode esperar", "Não se preocupe com", "Trocar de linguagem", "data não informada", "Opinião", "Vende cursos do assunto.", "Vale um teste curto", "Só observe"]) {
      expect(text).toContain(part);
    }
    const link = host.querySelector<HTMLAnchorElement>('a[href="https://example.org/fonte-1"]');
    expect(link?.rel).toContain("noreferrer");
    expect(link?.target).toBe("_blank");
    expect(primary()).toEqual(["Começar por aqui"]);
    // A indicada já vem aberta; as outras duas recolhem o que vem depois do motivo.
    expect([...host.querySelectorAll("summary")].filter((item) => item.textContent === "Detalhes e fontes")).toHaveLength(2);
    expect(link?.closest("details")).toBeNull();
    // A direção que só vale observar não tem botão.
    expect([...host.querySelectorAll("button")].filter((item) => item.textContent === "Escolher esta")).toHaveLength(1);
    expect(await axeSerious("Rumo com resultado")).toEqual([]);
  });

  it("começar cria o estudo, deixa a aula 1 com o servidor e propõe a semana", async () => {
    directions = directionsWith({ latest: view() });
    answer = (path) => {
      if (path.endsWith("/choose")) {
        const chosen = chosenView({ steps: { course: true, focus: true, firstLesson: { lessonId: "01-inicio", title: "O que é um bom resultado" } } });
        directions = directionsWith({ latest: chosen, current: chosen, suggestedDays: [{ weekday: 1, cue: null, time: null, minutes: 30 }, { weekday: 3, cue: null, time: null, minutes: 30 }, { weekday: 5, cue: null, time: null, minutes: 30 }] });
      }
      return new Response(null, { status: 204 });
    };
    await open();
    await click("Começar por aqui");
    expect(posts("/api/directions/2026-12-10-avaliar/choose").map((call) => call.body)).toEqual([{ directionId: "avaliar" }]);
    expect(posts("/api/courses/avaliar-2026-12-10/lessons/01-inicio/prepare")).toEqual([]);
    expect(primary()).toEqual(["Confirmar e ir para Agora"]);
    // A proposta vem logo abaixo da direção escolhida, antes das outras.
    const page = host.textContent ?? "";
    expect(page.indexOf("Minha semana")).toBeLessThan(page.indexOf("As outras direções"));
    expect(page.indexOf("Minha semana")).toBeLessThan(page.indexOf("Foco atual"));
    expect(posts("/api/routine")).toEqual([]);
    await click("Confirmar e ir para Agora");
    expect(posts("/api/routine").map((call) => call.body)).toEqual([
      { revision: null, routine: { version: 1, closedWeek: null, slack: 1, days: [1, 3, 5].map((weekday) => ({ weekday, cue: null, time: null, minutes: 30 })) } },
    ]);
    expect(location.hash).toBe("#/hoje");
  });

  it("confirmar a semana leva a Agora mesmo com a rotina gravada já na tela", async () => {
    const chosen = chosenView({ steps: { course: true, focus: true, firstLesson: { lessonId: "01-inicio", title: "O que é um bom resultado" } } });
    directions = directionsWith({ latest: chosen, current: chosen, suggestedDays: [{ weekday: 1, cue: null, time: null, minutes: 30 }] });
    answer = (path) => {
      if (path === "/api/routine") routine = { routine: { version: 1, days: [{ weekday: 1, cue: null, time: null, minutes: 30 }], slack: 0, closedWeek: null }, revision: "r1", issue: null };
      return new Response(null, { status: 204 });
    };
    await open();
    // A rotina nova chega e redesenha a tela enquanto outra consulta ainda responde.
    let release = () => {};
    const fetched = globalThis.fetch;
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/today")) await held;
      return fetched(url, init);
    });
    await click("Confirmar e ir para Agora");
    expect(host.textContent).not.toContain("Confirmar e ir para Agora");
    release();
    await settle();
    expect(location.hash).toBe("#/hoje");
  });

  it("o que parou no meio continua do mesmo ponto", async () => {
    const half = chosenView({ steps: { course: false, focus: false, firstLesson: null } });
    directions = directionsWith({ latest: half, current: half });
    await open();
    expect(host.textContent).toContain("ainda não foi criado");
    expect(primary()).toEqual(["Continuar de onde parou"]);
    await click("Continuar de onde parou");
    expect(posts("/api/directions/2026-12-10-avaliar/choose").map((call) => call.body)).toEqual([{ directionId: "avaliar" }]);
  });
});

describe("fim do teste", () => {
  const closePath = "/api/directions/2026-12-10-avaliar/close-trial";
  const others = () => [...host.querySelectorAll("details")].find((item) => item.textContent?.startsWith("As outras direções"));
  const section = () => [...host.querySelectorAll("section")].find((item) => item.querySelector(":scope > header h2")?.textContent === "Direção");

  beforeEach(() => {
    const ended = chosenView({ trialClosing: trialClosing() });
    directions = directionsWith({ latest: ended, current: ended });
  });

  it("trocar grava a decisão e abre as outras direções, com o foco no título", async () => {
    await open();
    expect(host.textContent).toContain("Você estudou em 3 dias e concluiu 2 de 5 aulas.");
    expect(others()?.open).toBe(false);
    answer = () => {
      directions = directionsWith({ latest: closedView("switch"), current: closedView("switch") });
      return new Response(null, { status: 204 });
    };
    await click("Trocar de direção");
    expect(posts(closePath).map((call) => call.body)).toEqual([{ revision: "r1", outcome: "switch" }]);
    expect(others()?.open).toBe(true);
    expect(host.textContent).toContain("Você decidiu trocar");
    expect(host.textContent!.indexOf("As outras direções desta pesquisa")).toBeLessThan(host.textContent!.indexOf("Montar a semana"));
    expect(document.activeElement).toBe(section()?.querySelector("h2"));
  });

  it("ajustar reabre as perguntas já respondidas, e a direção atual vai junto na pesquisa", async () => {
    await open();
    await click("Ajustar");
    expect((field("O que você faz") as HTMLTextAreaElement).value).toBe("Programo sistemas há cinco anos.");
    for (let step = 0; step < 4; step++) await click("Continuar");
    await click("Pesquisar");
    expect(posts("/api/directions/research").map((call) => call.body)).toMatchObject([{ review: { name: "2026-12-10-avaliar" } }]);
  });

  it("quem decidiu trocar ou ajustar pode voltar atrás", async () => {
    directions = directionsWith({ latest: closedView("adjust"), current: closedView("adjust") });
    await open();
    expect(button("Revisar as respostas")).toBeDefined();
    await click("Continuar com esta");
    expect(posts(closePath).map((call) => call.body)).toEqual([{ revision: "r1", outcome: "continue" }]);
  });

  it("com o teste por fechar, ou a direção deixada, nada pede para seguir nela", async () => {
    const steps = { course: true, focus: false, firstLesson: { lessonId: "01-intro", title: "Introdução" } };
    const ahead = ["Escrever a aula 1", "Pôr este em foco", "Ir para Agora"];
    routine = { ...noRoutine(), routine: { version: 1, days: [{ weekday: 1, cue: null, time: null, minutes: 30 }], slack: 0, closedWeek: null } };
    const ended = { ...chosenView({ trialClosing: trialClosing() }), steps };
    directions = directionsWith({ latest: ended, current: ended });
    await open();
    expect(ahead.filter(button)).toEqual([]);
    expect(host.textContent).not.toContain("A aula 1 ainda não foi escrita.");
    for (const outcome of ["switch", "adjust", "continue"] as const) {
      const closed = { ...closedView(outcome), steps };
      directions = directionsWith({ latest: closed, current: closed });
      await act(async () => root.render(null));
      await open();
      expect(ahead.filter(button)).toEqual(outcome === "continue" ? ahead : []);
    }
  });

  it("com outra aula sendo escrita, diz que esta espera, e o botão não pede nada", async () => {
    const chosen = { ...chosenView(), steps: { course: true, focus: true, firstLesson: { lessonId: "01-intro", title: "Introdução" } } };
    directions = directionsWith({ latest: chosen, current: chosen });
    preparation = { lessonRef: { courseId: "redes", lessonId: "02-tcp" }, title: "TCP", courseTitle: "Redes", state: "writing", researching: false, error: null };
    await open();
    await vi.waitFor(async () => { await settle(); expect(host.textContent).toContain("Espere a outra aula ficar pronta"); });
    expect(button("Escrever a aula 1")?.getAttribute("aria-disabled")).toBe("true");
    await click("Escrever a aula 1");
    expect(calls).toEqual([]);
  });

  it("a semana só é proposta depois da decisão", async () => {
    await open();
    expect(host.textContent).not.toContain("Confirmar e ir para Agora");
    expect(primary()).toEqual([]);
    expect(button("Montar a semana")).toBeDefined();
    answer = () => {
      directions = directionsWith({ latest: closedView("continue"), current: closedView("continue") });
      return new Response(null, { status: 204 });
    };
    await click("Continuar");
    expect(primary()).toEqual(["Confirmar e ir para Agora"]);
  });

  it.each(["switch", "adjust"] as const)("com a direção deixada (%s), a semana espera a nova", async (outcome) => {
    directions = directionsWith({ latest: closedView(outcome), current: closedView(outcome) });
    await open();
    expect(host.textContent).not.toContain("Confirmar e ir para Agora");
    expect(button("Montar a semana")).toBeDefined();
  });

  it("recusado, mostra a frase do servidor e mantém as saídas", async () => {
    await open();
    answer = () => Response.json({ error: { code: "conflict", message: "O rumo mudou." } }, { status: 409 });
    await click("Trocar de direção");
    expect(host.querySelector("[role='alert']")?.textContent).toBe("O rumo mudou.");
    expect(button("Ajustar")).toBeDefined();
    expect(await axeSerious("Rumo com o teste por fechar")).toEqual([]);
  });
});

describe("ver o que mudou", () => {
  it("mostra antes o que vai junto do rumo anterior e pede a revisão", async () => {
    directions = directionsWith({ latest: chosenView(), current: chosenView() });
    await open();
    await click("Ver o que mudou");
    expect(calls).toEqual([]);
    expect(host.textContent).toContain("Do rumo anterior vão também");
    expect(host.textContent).toContain("https://example.org/fonte-1");
    await click("Pesquisar");
    expect(posts("/api/directions/research").map((call) => call.body)).toEqual([{ review: { name: "2026-12-10-avaliar", revision: "r1" }, brief: view().brief }]);
  });

  it("nada mudou: diz isso e mantém o teste", async () => {
    const current = chosenView();
    directions = directionsWith({ current, latest: view({ name: "2026-12-17-avaliar", date: "2026-12-17", previous: current.name, changes: [{ ...source(9), effect: "none" }] }) });
    routine = { ...noRoutine(), routine: { version: 1, days: [{ weekday: 1, cue: null, time: null, minutes: 30 }], slack: 0, closedWeek: null } };
    await open();
    expect(host.textContent).toContain("Nada muda seu plano");
    expect(host.textContent).toContain("Relatório 9 sobre o trabalho");
    expect(primary()).toEqual(["Ir para Agora"]);
  });
});

describe("foco, semana e guardados", () => {
  it("troca o foco entre os estudos que já existem", async () => {
    await open();
    expect(host.textContent).toContain("Sistemas distribuídos");
    await click("Trocar");
    await click("Inglês técnico");
    expect(posts("/api/focus").map((call) => call.body)).toEqual([{ courseId: "ingles" }]);
  });

  it("sem outro estudo para pôr em foco, não oferece a troca", async () => {
    studies = { ...overview, courses: overview.courses.filter(({ id }) => id === "sd") };
    await open();
    expect(host.textContent).toContain("Foco atual");
    expect(button("Trocar")).toBeUndefined();
  });

  it("edita a semana sem perder a semana fechada nem a folga", async () => {
    routine = { issue: null, revision: "r1", routine: { version: 1, days: [{ weekday: 1, cue: "Depois do jantar", time: "20:00", minutes: 30 }, { weekday: 3, cue: null, time: null, minutes: 30 }], slack: 0, closedWeek: "2026-12-07" } };
    await open();
    expect(host.textContent).toContain("Depois do jantar");
    await click("Editar");
    await act(async () => field("sexta-feira").click());
    await click("Salvar a semana");
    expect(posts("/api/routine").map((call) => call.body)).toEqual([
      { revision: "r1", routine: { version: 1, slack: 0, closedWeek: "2026-12-07", days: [{ weekday: 1, cue: "Depois do jantar", time: "20:00", minutes: 30 }, { weekday: 3, cue: null, time: null, minutes: 30 }, { weekday: 5, cue: null, time: null, minutes: 30 }] } },
    ]);
  });

  it("os guardados seguem com as mesmas ações, também os que já têm estudo", async () => {
    board = {
      pending: 2,
      inbox: [savedCard("2026-12-10-filas", "Ler sobre filas")],
      lanes: [{ courseId: "sd", title: "Sistemas distribuídos", done: 1, total: 5, idleDays: null, accuracy: null, columns: { saved: [savedCard("2026-12-10-consenso", "Artigo de consenso")], todo: [], week: [], done: [] } }],
    };
    await open();
    expect(host.textContent).toContain("Para decidir");
    expect([...host.querySelectorAll("[data-saved-card]")].map((item) => item.getAttribute("href"))).toEqual(["#/orientador?ask=guardado&saved=2026-12-10-filas", "#/orientador?ask=guardado&saved=2026-12-10-consenso"]);
    expect(host.querySelector('[aria-keyshortcuts="G"]')).not.toBeNull();
    expect(host.querySelectorAll('button[aria-label="Descartar"]')).toHaveLength(2);
  });

  it("arquivo de rumo inválido é avisado, sem esconder o resto", async () => {
    directions = directionsWith({ issues: [{ path: "rumos/2026-12-01-x.json", message: "JSON inválido" }] });
    await open();
    expect(host.textContent).toContain("rumos/2026-12-01-x.json");
    expect(button("Descobrir meu rumo")).toBeDefined();
  });

  it("em inglês, com acessibilidade conferida", async () => {
    await open("en");
    expect(host.querySelector("h1")?.textContent).toBe("Direction");
    expect(button("Find my direction")).toBeDefined();
    expect(await axeSerious("Rumo vazio em inglês")).toEqual([]);
  });
});
