import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Composer } from "./Composer.tsx";
import { keepDraft, readDraft, resetDrafts } from "./draftStore.ts";

const flagState = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("../flags.ts", () => ({ flags: flagState }));

afterEach(() => {
  flagState.enginePicker = true;
  resetDrafts();
});

function render(initialDraft = "", draftKey: string | null = "conversa") {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Composer initialDraft={initialDraft} draftKey={draftKey ?? undefined} running={false} onSend={() => {}} onStop={() => {}} />
    </QueryClientProvider>,
  );
}

const box = (html: string) => html.match(/<textarea[^>]*>([^<]*)<\/textarea>/)?.[1] ?? "";

describe("rascunho guardado ao sair da conversa (card 234)", () => {
  it("guarda e esquece pela chave; texto vazio apaga", () => {
    keepDraft("conversa", "explica filas");
    keepDraft("estudo:redes", "e o TCP?");
    expect(readDraft("conversa")).toBe("explica filas");
    expect(readDraft("estudo:redes")).toBe("e o TCP?");
    keepDraft("conversa", "");
    expect(readDraft("conversa")).toBe("");
    expect(readDraft("outra")).toBe("");
  });

  it("flag ligada: a caixa volta com o rascunho guardado", () => {
    keepDraft("conversa", "explica filas com um exemplo");
    expect(box(render())).toBe("explica filas com um exemplo");
  });

  it("um rascunho vindo da rota vale mais que o guardado", () => {
    keepDraft("conversa", "antigo");
    expect(box(render("novo"))).toBe("novo");
  });

  it("cada tela tem o seu rascunho; sem chave, nada é lembrado", () => {
    keepDraft("conversa", "da conversa");
    expect(box(render("", "estudo:redes"))).toBe("");
    expect(box(render("", null))).toBe("");
  });

  it("flag desligada: a caixa também volta com o rascunho guardado", () => {
    flagState.enginePicker = false;
    keepDraft("conversa", "explica filas");
    expect(box(render())).toBe("explica filas");
  });
});

describe("rascunho sobrevive ao F5", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** O sessionStorage de uma aba; recarregar a página zera a memória dos módulos e mantém isto. */
  function tabStorage(overrides: Partial<Storage> = {}) {
    const items = new Map<string, string>();
    const storage = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
      clear: () => items.clear(),
      ...overrides,
    };
    vi.stubGlobal("sessionStorage", storage);
    return items;
  }
  const reload = async () => {
    vi.resetModules();
    return await import("./draftStore.ts");
  };

  it("o texto volta depois de recarregar, e apagado não volta", async () => {
    const items = tabStorage();
    (await reload()).keepDraft("check:sd/01", "porque a fila espera");
    expect((await reload()).readDraft("check:sd/01")).toBe("porque a fila espera");
    (await reload()).keepDraft("check:sd/01", "");
    expect((await reload()).readDraft("check:sd/01")).toBe("");
    expect(items.size).toBe(0);
  });

  it("armazenamento cheio, bloqueado ou ausente não quebra: fica na memória", async () => {
    const boom = () => {
      throw new DOMException("cheio", "QuotaExceededError");
    };
    tabStorage({ getItem: boom, setItem: boom, removeItem: boom });
    const blocked = await reload();
    blocked.keepDraft("conversa", "explica filas");
    expect(blocked.readDraft("conversa")).toBe("explica filas");
    expect(blocked.readDraft("outra")).toBe("");

    vi.stubGlobal("sessionStorage", undefined);
    const absent = await reload();
    absent.keepDraft("conversa", "x");
    expect(absent.readDraft("conversa")).toBe("x");
    absent.keepDraft("conversa", "");
    expect(absent.readDraft("conversa")).toBe("");
  });
});
