// @vitest-environment happy-dom
// Card 395: primeira abertura, chat e Quadro com o Claude Code ausente, sem login e com login vencido,
// e a recuperação depois do login em Configurações sem reiniciar o app.
import type { Board, ConversationEntry, EnginesResponse, OverviewResponse, TodayResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { App } from "../app/App.tsx";
import { LanguageContext } from "../language/language.ts";
import { resetDrafts } from "../tutor/draftStore.ts";
import { resetModelChoice } from "../tutor/modelChoice.ts";

type Claude = { status: "available" | "not_installed"; loginStatus: "logged_in" | "not_logged_in" | "unknown" };
type Engine = EnginesResponse["engines"][number];

class SilentEventSource {
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  close() {}
}

const emptyToday: TodayResponse = {
  session: null,
  needsInterview: true,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
};
const emptyBoard: Board = { pending: 0, inbox: [], lanes: [] };
const overview: OverviewResponse = {
  profileExists: false,
  courses: [],
  todayRemaining: 0,
  boardPending: 0,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};

function enginesFor(claude: Claude): EnginesResponse {
  const claudeEngine: Engine = {
    id: "claude", name: "Claude", status: claude.status, loginStatus: claude.loginStatus,
    models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }],
  };
  const codexEngine: Engine = {
    id: "codex", name: "Codex", status: "not_installed", loginStatus: "unknown", pilot: false,
    models: [{ id: "gpt-6.2-sol", efforts: ["default"] }],
  };
  return { engines: [claudeEngine, codexEngine] };
}

type Request = { path: string; method: string; body: unknown };
let claude: Claude;
let entries: ConversationEntry[];
let chatMode: "ok" | "auth";
let requests: Request[];
let root: Root;
let host: HTMLElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  claude = { status: "not_installed", loginStatus: "unknown" };
  entries = [];
  chatMode = "ok";
  requests = [];
  vi.stubGlobal("EventSource", SilentEventSource);
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const path = raw.replace(/^https?:\/\/[^/]+/, "");
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) as unknown : undefined;
    requests.push({ path, method, body });
    if (path.startsWith("/api/engines/preference")) return Response.json({ preference: null });
    if (path.startsWith("/api/engines")) return Response.json(enginesFor(claude));
    if (path === "/api/overview") return Response.json(overview);
    if (path === "/api/conversation") return Response.json({ entries });
    if (path === "/api/today") return Response.json(emptyToday);
    if (path === "/api/board") return Response.json(emptyBoard);
    if (path === "/api/today/ensure") return new Response(null, { status: 204 });
    if (path === "/api/chat" && method === "POST") {
      const message = (body as { message: string }).message;
      entries = [...entries, { at: `2026-12-16T10:00:0${entries.length}.000Z`, role: "user", text: message }];
      if (chatMode === "auth") {
        const failed: ConversationEntry = { at: `2026-12-16T10:00:0${entries.length}.000Z`, role: "assistant", text: "", error: { kind: "auth", message: "Not logged in" } };
        entries = [...entries, failed];
        return new Response(`${JSON.stringify({ type: "error", kind: "auth", message: "Not logged in" })}\n${JSON.stringify({ type: "done", entry: failed })}\n`, { status: 200 });
      }
      const reply: ConversationEntry = { at: `2026-12-16T10:00:0${entries.length}.000Z`, role: "assistant", text: "Vamos estudar filas." };
      entries = [...entries, reply];
      return new Response(`${JSON.stringify({ type: "text", text: "Vamos estudar filas." })}\n${JSON.stringify({ type: "done", entry: reply })}\n`, { status: 200 });
    }
    return Response.json({}, { status: 404 });
  }));
  document.documentElement.lang = "pt-BR";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetDrafts();
  resetModelChoice();
  location.hash = "";
});

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

async function open(hash: string, engineState: Claude) {
  claude = engineState;
  location.hash = hash;
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  client.setQueryData(queryKeys.engines, enginesFor(engineState));
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  client.setQueryData(queryKeys.overview, overview);
  client.setQueryData(queryKeys.today, emptyToday);
  client.setQueryData(queryKeys.board, emptyBoard);
  client.setQueryData(queryKeys.conversation, { entries });
  act(() => root.render(<LanguageContext value="pt"><QueryClientProvider client={client}><App /></QueryClientProvider></LanguageContext>));
  await flush();
}

function go(hash: string) {
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

function typeInto(textarea: HTMLTextAreaElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(textarea, value);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function buttonByText(label: string) {
  return Array.from(host.querySelectorAll("button")).find((button) => button.textContent?.trim() === label) ?? null;
}

function claudeCard() {
  return host.querySelector('main li[aria-labelledby$="-claude-name"]');
}

describe("quem ainda não entrou no Claude Code (card 395)", () => {
  it("instalado sem login: chat pausa com o caminho, Configurações confere e o chat volta a enviar sem reiniciar", async () => {
    await open("#/orientador", { status: "available", loginStatus: "not_logged_in" });
    const main = host.querySelector("main")!;
    // A abertura espera várias consultas, e sob carga elas passam do tempo fixo de flush.
    await act(() => vi.waitFor(() => expect(main.textContent).toContain("Antes da primeira sessão, me conte o que você quer estudar")));
    expect(main.textContent).toContain("O Claude ainda não está conectado. Entre na sua conta para enviar.");
    expect(main.querySelector('a[href="#/configuracoes?provedor=claude"]')?.textContent).toBe("Ver como conectar");
    const box = main.querySelector("textarea")!;
    typeInto(box, "Quero estudar filas");
    expect(main.querySelector<HTMLButtonElement>('button[aria-label="Enviar"]')?.disabled).toBe(true);
    expect(requests.some((item) => item.path === "/api/chat")).toBe(false);

    // A pessoa entra na conta no terminal; o app ainda tem o estado antigo até Conferir login.
    claude = { status: "available", loginStatus: "logged_in" };
    go("#/configuracoes?provedor=claude");
    await flush();
    expect(main.textContent).toContain("Não conectado");
    const check = claudeCard()?.querySelector<HTMLButtonElement>("button[data-provider-login]")!;
    expect(check.textContent).toBe("Conferir login");
    await act(async () => {
      check.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(requests.some((item) => item.path === "/api/engines?fresh=1")).toBe(true);
    expect(main.textContent).toContain("Conectado, pela sua assinatura");
    expect(claudeCard()?.querySelector("button[data-provider-login]")).toBeNull();

    go("#/orientador");
    await flush();
    expect(main.textContent).not.toContain("ainda não está conectado");
    const restored = main.querySelector("textarea")!;
    expect(restored.value).toBe("Quero estudar filas");
    const send = main.querySelector<HTMLButtonElement>('button[aria-label="Enviar"]')!;
    expect(send.disabled).toBe(false);
    await act(async () => {
      send.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(requests.filter((item) => item.path === "/api/chat")).toHaveLength(1);
    expect(requests.find((item) => item.path === "/api/chat")?.body).toMatchObject({ message: "Quero estudar filas" });
  });

  it("Claude Code ausente: Rumo diz o que falta e como resolver; instalar e conferir recupera sem reiniciar", async () => {
    await open("#/rumo", { status: "not_installed", loginStatus: "unknown" });
    const main = host.querySelector("main")!;
    expect(main.textContent).toContain("O Claude Code não está instalado neste computador. Para instalar, execute no PowerShell irm https://claude.ai/install.ps1 | iex, rode claude auth login e entre na sua conta para usar o orientador.");
    expect(main.querySelector('a[href="#/configuracoes?provedor=claude"]')?.textContent).toBe("Ver como conectar");

    go("#/configuracoes?provedor=claude");
    await flush();
    expect(main.textContent).toContain("Não instalado");
    expect(main.textContent).toContain("Instale o Claude Code no computador. No PowerShell, execute irm https://claude.ai/install.ps1 | iex.");
    expect(main.textContent).toContain("claude auth login");
    claude = { status: "available", loginStatus: "logged_in" };
    const check = claudeCard()?.querySelector<HTMLButtonElement>("button[data-provider-login]")!;
    await act(async () => {
      check.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(main.textContent).toContain("Conectado, pela sua assinatura");
    expect(claudeCard()?.querySelector("button[data-provider-login]")).toBeNull();

    go("#/rumo");
    await flush();
    expect(main.textContent).not.toContain("O Claude Code não está instalado neste computador.");
  });

  it("login vencido: o chat mostra os passos, tenta de novo e recebe a resposta sem reiniciar", async () => {
    // A CLI ainda diz conectado, mas a chamada ao Claude falha por autenticação até entrar de novo.
    await open("#/orientador", { status: "available", loginStatus: "logged_in" });
    chatMode = "auth";
    const main = host.querySelector("main")!;
    const box = main.querySelector("textarea")!;
    typeInto(box, "Quero estudar filas");
    const send = main.querySelector<HTMLButtonElement>('button[aria-label="Enviar"]')!;
    expect(send.disabled).toBe(false);
    await act(async () => {
      send.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    await flush();
    expect(main.textContent).toContain("Entre na sua conta do Claude Code para continuar.");
    expect(main.textContent).toContain("claude auth login");
    expect(main.textContent).toContain("instale o Claude Code: no PowerShell, execute irm https://claude.ai/install.ps1 | iex e repita o passo 2.");
    const retry = buttonByText("Tentar de novo");
    expect(retry).not.toBeNull();

    // Depois de renovar o login, o mesmo botão manda a pergunta de novo e a resposta chega.
    chatMode = "ok";
    await act(async () => {
      retry?.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    await flush();
    expect(main.textContent).toContain("Vamos estudar filas.");
    const chats = requests.filter((item) => item.path === "/api/chat");
    expect(chats).toHaveLength(2);
    expect(chats[1]?.body).toMatchObject({ message: "Quero estudar filas" });
  });
});
