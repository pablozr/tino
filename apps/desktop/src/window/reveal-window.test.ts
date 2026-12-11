import { describe, expect, it } from "vitest";
import { revealWindow, type RevealableWindow } from "./reveal-window";

/** Janela de mentira: `ignoredShows` imita o Windows ignorando a primeira exibição de um processo aberto oculto. */
function fakeWindow(state: { minimized?: boolean; ignoredShows?: number } = {}) {
  let minimized = state.minimized ?? false;
  let visible = false;
  let ignored = state.ignoredShows ?? 0;
  const calls: string[] = [];
  const win: RevealableWindow = {
    isMinimized: () => minimized,
    isVisible: () => visible,
    restore: () => {
      calls.push("restore");
      minimized = false;
    },
    show: () => {
      calls.push("show");
      if (ignored > 0) ignored -= 1;
      else visible = true;
    },
    focus: () => calls.push("focus"),
  };
  return { win, calls, visible: () => visible, minimized: () => minimized };
}

describe("revealWindow", () => {
  it("mostra e dá foco numa janela escondida", () => {
    const fake = fakeWindow();
    revealWindow(fake.win);
    expect(fake.visible()).toBe(true);
    expect(fake.calls).toEqual(["show", "focus"]);
  });

  it("tira da barra de tarefas uma janela minimizada", () => {
    const fake = fakeWindow({ minimized: true });
    revealWindow(fake.win);
    expect(fake.minimized()).toBe(false);
    expect(fake.calls).toEqual(["restore", "show", "focus"]);
  });

  it("mostra de novo quando o sistema ignora a primeira exibição", () => {
    const fake = fakeWindow({ ignoredShows: 1 });
    revealWindow(fake.win);
    expect(fake.visible()).toBe(true);
    expect(fake.calls).toEqual(["show", "show", "focus"]);
  });
});
