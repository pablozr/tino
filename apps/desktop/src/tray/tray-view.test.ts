import { describe, expect, it, vi } from "vitest";
import { trayMessages } from "./messages";
import { trayMenu, trayView } from "./tray-view";

describe("trayView", () => {
  it("oferece religar só quando o servidor caiu ou a porta está ocupada", () => {
    expect(trayView("crashed")).toEqual({ tooltip: "Tino · servidor parado", canRetry: true });
    expect(trayView("port-busy").canRetry).toBe(true);
    for (const state of ["starting", "ready", "reused", "stopped"] as const) {
      expect(trayView(state)).toEqual({ tooltip: "Tino", canRetry: false });
    }
  });

  it("em inglês usa o texto do glossário para o estado do servidor", () => {
    expect(trayView("crashed", "en")).toEqual({ tooltip: "Tino · server stopped", canRetry: true });
    expect(trayView("port-busy", "en").canRetry).toBe(true);
    for (const state of ["starting", "ready", "reused", "stopped"] as const) {
      expect(trayView(state, "en")).toEqual({ tooltip: "Tino", canRetry: false });
    }
  });
});

describe("trayMenu", () => {
  it("mantém os nomes em português", () => {
    const actions = { onOpen: vi.fn(), onRetry: vi.fn(), onQuit: vi.fn() };
    expect(trayMenu("pt", { canRetry: true }, actions).map((item) => item.label)).toEqual([
      "Abrir",
      "Tentar religar o servidor",
      "Sair",
    ]);
    expect(trayMenu("pt", { canRetry: false }, actions).map((item) => item.label)).toEqual(["Abrir", "Sair"]);
  });

  it("em inglês usa exatamente os nomes citados pelos avisos do app", () => {
    const actions = { onOpen: vi.fn(), onRetry: vi.fn(), onQuit: vi.fn() };
    expect(trayMessages.en.quit).toBe("Quit");
    expect(trayMessages.en.retry).toBe("Try to reconnect the server");
    const items = trayMenu("en", { canRetry: true }, actions);
    expect(items.map((item) => item.label)).toEqual(["Open", "Try to reconnect the server", "Quit"]);
    items[1]!.click();
    items[2]!.click();
    expect(actions.onRetry).toHaveBeenCalledOnce();
    expect(actions.onQuit).toHaveBeenCalledOnce();
    expect(trayMenu("en", { canRetry: false }, actions).map((item) => item.label)).toEqual(["Open", "Quit"]);
  });
});
