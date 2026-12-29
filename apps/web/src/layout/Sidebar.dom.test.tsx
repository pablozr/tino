// @vitest-environment happy-dom
// Card 263: depois de arquivar (ou desarquivar) pelo teclado, o foco vai a um lugar previsível (lacuna 2 do relatório 261).
import type { Language, OverviewResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { Sidebar } from "./Sidebar.tsx";

type Course = OverviewResponse["courses"][number];
const study = (id: string, title: string, lastActivityAt: string, archived = false): Course => ({
  id,
  title,
  goal: "g",
  lessons: [{ id: "01", title: "Introdução", summary: "s", minutes: 10, hasCheck: false, written: true }],
  planned: [],
  total: 1,
  done: 0,
  completed: [],
  next: { id: "01", title: "Introdução" },
  archived,
  lastActivityAt,
});
// Ordem da lateral (mais recente primeiro): Redes, Bancos, Compiladores.
const redes = study("redes", "Redes", "2026-12-10T10:00:00.000Z");
const bancos = study("bancos", "Bancos de dados", "2026-12-09T10:00:00.000Z");
const compiladores = study("comp", "Compiladores", "2026-12-08T10:00:00.000Z");
const antigo = study("antigo", "Estudo antigo", "2026-11-01T10:00:00.000Z", true);

let root: Root;
let host: HTMLDivElement;
let posts: unknown[];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  posts = [];
  // Guarda só o POST de arquivar. A releitura da lista que vem depois falha no esquema e o cache mantém a lista antiga.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") posts.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function render(courses: Course[], language: Language = "pt", counts = { todayRemaining: 0, boardPending: 0 }) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  const overview: OverviewResponse = {
    profileExists: true,
    courses,
    ...counts,
    issues: [],
    tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
  };
  client.setQueryData(queryKeys.overview, overview);
  act(() =>
    root.render(
      <LanguageContext value={language}>
        <QueryClientProvider client={client}>
          <Sidebar connected={language === "pt"} />
        </QueryClientProvider>
      </LanguageContext>,
    ),
  );
}

const link = (id: string) => host.querySelector<HTMLAnchorElement>(`nav a[href="#/estudo/${id}"]`);

/** Nome lido pelo leitor de tela a partir de `aria-labelledby` (card 364: interface e conteúdo têm idiomas próprios). */
function accessibleName(element: Element | null): string {
  const ids = element?.getAttribute("aria-labelledby")?.split(/\s+/).filter(Boolean) ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
}

function optionsButton(title: string, prefix = "Opções de"): HTMLButtonElement {
  const button = [...host.querySelectorAll<HTMLButtonElement>("button[aria-labelledby]")].find(
    (item) => accessibleName(item) === `${prefix} ${title}`,
  );
  expect(button).toBeDefined();
  return button as HTMLButtonElement;
}

it("Esc fecha primeiro as opções e depois a lateral, sem chegar à conversa", () => {
  render([redes]);
  const toggle = host.querySelector("button")!;
  const more = optionsButton("Redes");
  const outside = vi.fn();
  window.addEventListener("keydown", outside);
  try {
    act(() => toggle.click());
    act(() => more.focus());
    act(() => more.click());
    const item = document.getElementById(more.getAttribute("aria-controls")!)!.querySelector("button")!;
    act(() => item.focus());
    const escape = () => act(() => { document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    escape();
    expect(document.activeElement).toBe(more);
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    escape();
    expect(document.activeElement).toBe(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(outside).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener("keydown", outside);
  }
});

/** Teclado: foco no botão Opções do estudo, Enter abre o menu, Tab vai ao item e Enter escolhe. */
function chooseFromKeyboard(title: string) {
  const more = optionsButton(title);
  act(() => more.focus());
  act(() => more.click());
  const panel = document.getElementById(more.getAttribute("aria-controls") ?? "") as HTMLElement;
  const item = panel.querySelector<HTMLButtonElement>("button") as HTMLButtonElement;
  act(() => item.focus());
  act(() => item.click());
}

describe("foco depois de arquivar pela lateral", () => {
  it("vai ao estudo seguinte da lista", async () => {
    render([redes, bancos, compiladores]);
    chooseFromKeyboard("Bancos de dados");
    expect(document.activeElement).toBe(link("comp"));
    await vi.waitFor(() => expect(posts).toEqual([{ archived: true }]));
  });

  it("vai ao anterior quando o arquivado era o último da lista", () => {
    render([redes, bancos, compiladores]);
    chooseFromKeyboard("Compiladores");
    expect(document.activeElement).toBe(link("bancos"));
  });

  it("vai ao título Estudos quando a lista fica vazia", () => {
    render([redes]);
    chooseFromKeyboard("Redes");
    expect(document.activeElement?.textContent).toBe("Estudos");
  });

  it("desarquivar segue a mesma regra na lista de arquivados", async () => {
    render([redes, antigo]);
    const archived = host.querySelector("details") as HTMLDetailsElement;
    archived.open = true;
    chooseFromKeyboard("Estudo antigo");
    expect(document.activeElement?.textContent).toBe("Estudos");
    await vi.waitFor(() => expect(posts).toEqual([{ archived: false }]));
  });
});

describe("lateral em inglês", () => {
  it("traduz o menu, as contagens, as opções e os avisos, e mantém o título do estudo", () => {
    render([redes, antigo], "en", { todayRemaining: 2, boardPending: 1 });
    expect(host.querySelector("nav")?.getAttribute("aria-label")).toBe("Main");
    const links = [...host.querySelectorAll("nav > a")].map((item) => item.textContent);
    expect(links).toEqual(["Chat", "Today2, 2 left", "Board1, 1 pending", "Settings"]);
    expect(accessibleName(link("redes"))).toMatch(/^Redes, 0 of 1 lesson, .*(ago|yesterday|just now)$/);
    expect(host.textContent).toContain("Courses");
    expect(host.textContent).toContain("Archived · 1");
    expect(host.textContent).toContain("Reconnecting to the server");
    expect(host.textContent).toContain("Your courses stay on this computer, in the courses folder.");
    const more = optionsButton("Redes", "Options for");
    act(() => more?.click());
    expect(document.getElementById(more?.getAttribute("aria-controls") ?? "")?.textContent).toBe("Archive");
  });

  it("sem estudos, convida a criar o primeiro", () => {
    render([], "en");
    expect(host.textContent).toContain("Your courses show up here when you choose a subject in the chat.");
    expect([...host.querySelectorAll('a[href="#/orientador"]')].map((item) => item.textContent)).toEqual(["Chat", "Create a course"]);
  });
});

// Card 397: o vite.config entrega o CSS da lateral a este teste; a medida em pixels no aplicativo está no PR.
describe("espaços da lateral", () => {
  const px = (value: string) => Number.parseFloat(value) || 0;

  it.each(["pt", "en"] as const)("o contorno do título dos estudos abraça o texto, com o espaço de cima fora dele (%s)", (language) => {
    render([redes], language);
    const title = [...host.querySelectorAll<HTMLElement>('span[tabindex="-1"]')].find((item) => /^(Estudos|Courses)$/.test(item.textContent ?? ""));
    const style = getComputedStyle(title!);
    expect(px(style.paddingTop)).toBeGreaterThan(0);
    expect(Math.abs(px(style.paddingTop) - px(style.paddingBottom))).toBeLessThanOrEqual(2);
    expect(px(style.marginTop)).toBeGreaterThanOrEqual(8);
  });

  it("o aviso de reconexão não encosta no que vem acima", () => {
    render([redes], "en");
    const notice = [...host.querySelectorAll<HTMLElement>('[role="status"]')].find((item) => item.textContent?.startsWith("Reconnecting"));
    expect(px(getComputedStyle(notice!).marginTop)).toBeGreaterThanOrEqual(8);
  });
});
