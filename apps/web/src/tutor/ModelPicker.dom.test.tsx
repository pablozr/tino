// @vitest-environment happy-dom
// Card 253: o único arquivo de teste do web com DOM; os demais seguem no ambiente node com renderToStaticMarkup.
import type { EnginesResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { resetModelChoice } from "./modelChoice.ts";
import { ModelPicker } from "./ModelPicker.tsx";

const all = ["default", "low", "medium", "high"] as const;
/** Catálogo fictício no formato de GET /api/engines: os dois provedores instalados e conectados, com o piloto do Codex ativo (card 250). */
const engines: EnginesResponse["engines"] = [
  { id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: [...all] }] },
  {
    id: "codex",
    name: "Codex",
    status: "installed",
    loginStatus: "logged_in",
    pilot: true,
    models: [
      { id: "gpt-6.2-sol", efforts: [...all] },
      { id: "gpt-6.2-astra", efforts: [...all] },
    ],
  },
];

let root: Root;
let host: HTMLDivElement;
let saves: unknown[];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  saves = [];
  // O servidor fictício só responde a gravação da preferência; o resto já vem no cache do TanStack Query.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      const preference = JSON.parse(String(init?.body ?? "null"));
      saves.push(preference);
      return new Response(JSON.stringify({ preference }), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  client.setQueryData(queryKeys.engines, { engines });
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<QueryClientProvider client={client}><ModelPicker /></QueryClientProvider>));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  resetModelChoice();
});

const trigger = () => host.querySelector<HTMLButtonElement>("button[aria-haspopup=dialog]");
const option = (value: string) => host.querySelector<HTMLInputElement>(`[role=dialog] input[value="${value}"]`);
const click = async (element: HTMLElement | null) => {
  if (!element) throw new Error("elemento não encontrado");
  await act(async () => element.click());
};

describe("seletor com DOM de verdade (card 253)", () => {
  it.each(["painel", "botão"])("Esc no %s fecha e devolve o foco sem acionar o atalho da conversa", async (from) => {
    await click(trigger());
    const button = trigger()!;
    expect(document.activeElement).toBe(option("claude"));
    if (from === "botão") act(() => button.focus());
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => { document.activeElement?.dispatchEvent(escape); });
    expect(escape.defaultPrevented).toBe(true);
    expect(host.querySelector("[role=dialog]")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("Tab atravessa os grupos na ordem visual e sair fecha sem puxar o foco", async () => {
    const next = host.appendChild(document.createElement("button"));
    await click(trigger());
    const stops = [...host.querySelectorAll<HTMLInputElement>("input:checked")];
    expect(stops.map((input) => input.value)).toEqual(["claude", "claude-sonnet-5-5", "default"]);
    for (const input of stops) {
      act(() => input.focus());
      expect(document.activeElement).toBe(input);
      expect(trigger()?.getAttribute("aria-expanded")).toBe("true");
    }
    act(() => next.focus());
    expect(document.activeElement).toBe(next);
    expect(trigger()?.getAttribute("aria-expanded")).toBe("false");
  });

  /** Saída do foco sem destino, como o navegador avisa quando não há próximo controle ou a janela perde o foco. */
  function leaveWithoutTarget(key?: KeyboardEventInit) {
    const from = document.activeElement as HTMLElement;
    act(() => {
      if (key) from.dispatchEvent(new KeyboardEvent("keydown", { ...key, bubbles: true }));
      from.blur();
    });
  }

  it.each([false, true])("Tab sem próximo controle fecha e deixa o foco no botão (Shift: %s)", async (shiftKey) => {
    await click(trigger());
    act(() => option("default")?.focus());
    leaveWithoutTarget({ key: "Tab", shiftKey });
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(trigger()?.getAttribute("aria-expanded")).toBe("false");
  });

  /** No Chromium, clicar num texto passa o foco para o ancestral focável mais próximo; no app, fora do painel, é o <main>. */
  function clickText(text: HTMLElement) {
    const target = text.closest<HTMLElement>("[tabindex], button, a, input");
    act(() => {
      text.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      target?.focus();
    });
  }

  it("clicar num texto do painel mantém aberto; clicar no main fecha (card 354)", async () => {
    const main = document.createElement("main");
    main.tabIndex = -1;
    host.replaceWith(main);
    main.append(host);
    try {
      await click(trigger());
      const destinations: (EventTarget | null)[] = [];
      host.addEventListener("focusout", (event) => destinations.push(event.relatedTarget));

      clickText(host.querySelector<HTMLElement>("[role=dialog] > p")!);
      expect(trigger()?.getAttribute("aria-expanded")).toBe("true");
      expect(document.activeElement).toBe(host.querySelector("[role=dialog]"));

      act(() => main.focus());
      expect(destinations.at(-1)).toBe(main);
      expect(trigger()?.getAttribute("aria-expanded")).toBe("false");
    } finally {
      main.replaceWith(host);
    }
  });

  it("o painel ocupa só o espaço entre a área visível e o botão (card 354)", async () => {
    let top = 285;
    host.style.overflowY = "auto";
    const tops = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, this === host ? 40 : top, 100, 30);
    });
    await click(trigger());
    expect(host.querySelector<HTMLElement>("[role=dialog]")?.style.maxHeight).toBe("229px");
    top = 185;
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(host.querySelector<HTMLElement>("[role=dialog]")?.style.maxHeight).toBe("129px");
    tops.mockRestore();
  });

  it("um aviso novo no topo encolhe o painel aberto, sem tirar o foco nem a opção da vista (card 359)", async () => {
    const observers: { run: () => void; boxes: Element[] }[] = [];
    vi.stubGlobal("ResizeObserver", class {
      entry = { run: () => {}, boxes: [] as Element[] };
      constructor(run: () => void) { this.entry.run = run; observers.push(this.entry); }
      observe(box: Element) { this.entry.boxes.push(box); }
      disconnect() { this.entry.boxes = []; }
    });
    let areaTop = 24;
    let optionTop = 285;
    host.style.overflowY = "auto";
    const tops = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, this === host ? areaTop : this.matches("label") ? optionTop : 285, 100, 30);
    });
    const heights = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
      return Number.parseFloat(this.style.maxHeight) || 0;
    });
    const scrolled = vi.spyOn(HTMLElement.prototype, "scrollIntoView");
    try {
      await click(trigger());
      const panel = host.querySelector<HTMLElement>("[role=dialog]")!;
      expect(panel.style.maxHeight).toBe("245px");
      const focused = document.activeElement;
      expect(panel.contains(focused)).toBe(true);
      const area = observers.find((observer) => observer.boxes.includes(host))!;
      scrolled.mockClear();

      areaTop = 113;
      act(() => area.run());
      expect(panel.style.maxHeight).toBe("156px");
      expect(document.activeElement).toBe(focused);
      expect(scrolled.mock.contexts).toEqual([focused?.closest("label")]);

      // Quem rolou o painel para longe da opção com foco fica onde está.
      scrolled.mockClear();
      optionTop = 100;
      areaTop = 60;
      act(() => area.run());
      expect(panel.style.maxHeight).toBe("209px");
      expect(scrolled.mock.contexts).not.toContain(focused?.closest("label"));

      // Com a janela nova, outra área passa a cortar o painel e também é observada.
      document.body.style.overflowY = "auto";
      act(() => { window.dispatchEvent(new Event("resize")); });
      expect(area.boxes).toEqual([host, document.body]);

      await click(trigger());
      expect(area.boxes).toEqual([]);
    } finally {
      document.body.style.overflowY = "";
      for (const spy of [tops, heights, scrolled]) spy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("trocar de janela não fecha, mesmo depois de andar com Tab", async () => {
    await click(trigger());
    const model = option("claude-sonnet-5-5")!;
    act(() => {
      option("claude")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
      model.focus();
    });
    leaveWithoutTarget();
    expect(trigger()?.getAttribute("aria-expanded")).toBe("true");
  });

  it("abrir, escolher provedor e modelo e fechar grava a preferência uma vez só", async () => {
    await click(trigger());
    expect(trigger()?.getAttribute("aria-expanded")).toBe("true");

    await click(option("codex"));
    await click(option("gpt-6.2-astra"));
    expect(option("codex")?.checked).toBe(true);
    expect(option("gpt-6.2-astra")?.checked).toBe(true);
    expect(saves).toHaveLength(0);

    await click(trigger());
    expect(trigger()?.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("[role=dialog]")).toBeNull();
    expect(saves).toEqual([{ engineId: "codex", modelId: "gpt-6.2-astra", effort: "default" }]);
    expect(trigger()?.getAttribute("aria-label")).toBe("Codex GPT-6.2 Astra · Padrão, provedor e modelo");
    // Card 255 (WCAG 2.5.3): o nome acessível começa pelo texto que aparece no botão.
    const visible = Array.from(trigger()?.querySelectorAll("span") ?? [], (span) => span.textContent).join(" ");
    expect(visible).toBe("Codex GPT-6.2 Astra · Padrão");
    expect(trigger()?.getAttribute("aria-label")?.startsWith(visible)).toBe(true);
  });

  it("abrir e fechar sem escolher nada não grava", async () => {
    await click(trigger());
    await click(trigger());
    expect(saves).toHaveLength(0);
  });
});
