// @vitest-environment happy-dom
// Card 264: o painel "Guardar link" pelo teclado (lacunas 5, 6 e 7 do relatório 261, WCAG 2.4.3).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveInterest } from "./SaveInterest.tsx";

/** Resposta fictícia de POST /api/saved. */
const item = {
  id: "2026-12-11-consenso",
  kind: "link",
  url: "https://exemplo.com/consenso",
  title: "https://exemplo.com/consenso",
  savedAt: "2026-12-11T10:00:00.000Z",
  courseId: null,
  status: "open",
  resolvedAt: null,
  ref: null,
};

let root: Root;
let host: HTMLDivElement;
let after: HTMLAnchorElement;
let posts: unknown[];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  posts = [];
  // Guarda o POST de guardar e responde com um item fictício; as releituras do quadro recebem uma resposta vazia.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method !== "POST") return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
      posts.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ item }), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  host = document.createElement("div");
  // Um cartão do quadro depois do painel: é para onde o Tab leva o foco ao sair dele.
  after = document.createElement("a");
  after.href = "#/estudo/sd";
  after.textContent = "Replicação com líder";
  document.body.append(host, after);
  root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => root.render(<QueryClientProvider client={client}>{<SaveInterest />}</QueryClientProvider>));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  after.remove();
  vi.unstubAllGlobals();
});

const trigger = () => host.querySelector<HTMLButtonElement>("button[aria-keyshortcuts=G]") as HTMLButtonElement;
const field = () => host.querySelector<HTMLInputElement>("input[aria-label='Link ou assunto']");
const button = (name: RegExp) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => name.test(b.textContent ?? "")) as HTMLButtonElement;

function open() {
  act(() => trigger().focus());
  act(() => trigger().click());
  expect(field()).not.toBeNull();
  expect(document.activeElement).toBe(field());
}

function escape(from: Element) {
  act(() => {
    from.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

/** O Tab do navegador: o foco sai de `from` e vai para `to`, com `relatedTarget` apontando o destino. */
function tab(from: HTMLElement, to: HTMLElement) {
  act(() => {
    from.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: to }));
    to.focus();
  });
}

describe("painel Guardar link pelo teclado", () => {
  it("Esc no campo fecha e devolve o foco ao botão", () => {
    open();
    escape(field() as HTMLInputElement);
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
  });

  it("Esc com o foco em Cancelar também fecha e devolve o foco", () => {
    open();
    tab(field() as HTMLInputElement, button(/Cancelar/));
    escape(button(/Cancelar/));
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("Cancelar fecha e devolve o foco ao botão", () => {
    open();
    act(() => button(/Cancelar/).click());
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("guardar com Enter fecha e devolve o foco ao botão", async () => {
    open();
    const input = field() as HTMLInputElement;
    act(() => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setValue?.call(input, "https://exemplo.com/consenso");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await vi.waitFor(() => expect(field()).toBeNull());
    expect(posts).toHaveLength(1);
    expect(document.activeElement).toBe(trigger());
  });

  it("Tab para fora do painel fecha sem puxar o foco e sem apagar o texto", () => {
    open();
    const input = field() as HTMLInputElement;
    act(() => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setValue?.call(input, "consenso");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    tab(input, button(/Cancelar/));
    tab(button(/Cancelar/), button(/^Guardar(?! link)/));
    tab(button(/^Guardar(?! link)/), after);
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(after);
    open();
    expect(field()?.value).toBe("consenso");
  });

  it("Shift+Tab do campo de volta ao botão mantém o painel aberto", () => {
    open();
    tab(field() as HTMLInputElement, trigger());
    expect(field()).not.toBeNull();
  });

  it("perder o foco da janela (sem destino) não fecha o painel", () => {
    open();
    act(() => {
      field()?.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
    });
    expect(field()).not.toBeNull();
  });
});
