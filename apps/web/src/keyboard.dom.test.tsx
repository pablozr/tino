// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "./api/query-keys.ts";
import { SettingsScreen } from "./settings/SettingsScreen.tsx";
import { TodayScreen } from "./today/TodayScreen.tsx";

vi.mock("./flags.ts", () => ({ flags: { enginePicker: true } }));

beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); });
afterEach(() => { vi.unstubAllGlobals(); });

// O happy-dom não navega com Tab. Verificamos a ordem nativa e o foco após cada mudança de seleção.
it.each(["Agora", "Configurações"])("%s mantém todos os botões na ordem visual", async (screen) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const today = screen === "Agora";
  const items = ["a", "b", "c"].map((id) => ({
    id, title: id, minutes: 10, kind: "lesson", status: id === "a" ? "done" : "pending",
  }));
  client.setQueryData(queryKeys.today, {
    session: { items, generation: { state: "idle" } }, nextStep: { now: { kind: "start_lesson", lessonRef: { courseId: "sd", lessonId: "b" }, title: "b", courseTitle: "sd", minutes: 10, reason: { code: "next_lesson", done: 1, total: 3 } }, then: null },
    andamento: { last14: [], sessions14: 1 },
  });
  client.setQueryData(queryKeys.engines, {
    engines: ["claude", "codex"].map((id) => ({ id, status: "available", loginStatus: "not_logged_in", loginCommand: "codex login", models: [] })),
  });
  vi.stubGlobal("tinoUpdate", { getInfo: async () => ({ version: "1.0", portable: false }), checkForUpdates: vi.fn() });
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}>{today ? <TodayScreen /> : <SettingsScreen />}</QueryClientProvider>,
    ));
    // A sessão abre recolhida; aberta, as linhas entram na ordem.
    act(() => host.querySelector("summary")?.click());
    const controls = [...host.querySelectorAll<HTMLElement>("button, a[href]")];
    expect(controls.map((control) => control.dataset.sessionRow ?? control.closest("li")?.querySelector("h3")?.textContent ?? control.textContent?.trim()))
      .toEqual(today ? [expect.stringContaining("Começar"), "a", "b", "c", "Por que essa ordem?"] : ["Claude", "Claude", "Codex", "Codex", "Procurar atualização"]);
    for (const control of controls) {
      expect(control.tabIndex).toBe(0);
      act(() => control.focus());
      expect(document.activeElement).toBe(control);
    }
  } finally {
    act(() => root.unmount());
    host.remove();
    client.clear();
  }
});
