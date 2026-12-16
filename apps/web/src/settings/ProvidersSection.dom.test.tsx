// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { ProvidersSection } from "./ProvidersSection.tsx";

it("mostra login não confirmado se a nova checagem do Claude falhar com o seletor desligado", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const fetch = vi.fn(async () => new Response("erro", { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(queryKeys.engines, {
    engines: [{ id: "claude", name: "Claude", status: "available", loginStatus: "not_logged_in", models: [] }],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);

  try {
    act(() => root.render(<QueryClientProvider client={client}><ProvidersSection picker={false} /></QueryClientProvider>));
    expect(host.querySelector('[data-tone="off"]')?.textContent).toBe("Não conectado");
    const button = host.querySelector<HTMLButtonElement>("button[data-provider-login]");
    expect(button).not.toBeNull();
    await act(async () => button?.click());
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-tone="unknown"]')?.textContent).toBe("Login não confirmado");
  } finally {
    act(() => root.unmount());
    host.remove();
    client.clear();
    vi.unstubAllGlobals();
  }
});

const pilotLogin = "$env:CODEX_HOME = 'C:\\Estudos\\Tino\\codex-pilot'; codex login";

it.each([
  ["pt", "Copiar o comando", "Comando copiado"],
  ["en", "Copy the command", "Command copied"],
] as const)("copia o comando de login de cada provedor e avisa (%s, card 383)", async (language, label, done) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(queryKeys.engines, {
    engines: [
      { id: "claude", name: "Claude", status: "available", loginStatus: "not_logged_in", models: [] },
      { id: "codex", name: "Codex", status: "installed", loginStatus: "not_logged_in", loginCommand: pilotLogin, models: [] },
    ],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);

  try {
    act(() =>
      root.render(
        <LanguageContext value={language}>
          <QueryClientProvider client={client}>
            <ProvidersSection picker />
          </QueryClientProvider>
        </LanguageContext>,
      ),
    );
    const buttons = [...host.querySelectorAll<HTMLButtonElement>("button[data-copy-command]")];
    expect(buttons.map((button) => button.textContent)).toEqual([label, label]);
    const commands = ["claude auth login", pilotLogin];
    for (const [index, button] of buttons.entries()) {
      const card = button.closest("li[aria-labelledby]");
      await act(async () => button.click());
      expect(writeText).toHaveBeenLastCalledWith(commands[index]);
      expect(card?.querySelector("ol code")?.textContent).toBe(commands[index]);
      expect(button.textContent).toBe(done);
      expect([...(card?.querySelectorAll('[role="status"]') ?? [])].map((status) => status.textContent)).toContain(done);
    }
    expect(writeText).toHaveBeenCalledTimes(2);
  } finally {
    act(() => root.unmount());
    host.remove();
    client.clear();
    writeText.mockRestore();
    vi.unstubAllGlobals();
  }
});

it.each([
  ["pt", "Copiar o comando", "Comando copiado", "Não deu para copiar. Selecione o texto e copie à mão."],
  ["en", "Copy the command", "Command copied", "Couldn't copy. Select the text and copy it by hand."],
] as const)("avisa quando o Windows recusa copiar o comando, sem mostrar o sucesso e mantendo o texto (%s, card 404)", async (language, label, done, failed) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("negado"));
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const claudeCommand = "claude auth login";
  client.setQueryData(queryKeys.engines, {
    engines: [
      { id: "claude", name: "Claude", status: "available", loginStatus: "not_logged_in", models: [] },
      { id: "codex", name: "Codex", status: "installed", loginStatus: "not_logged_in", loginCommand: pilotLogin, models: [] },
    ],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);

  try {
    act(() =>
      root.render(
        <LanguageContext value={language}>
          <QueryClientProvider client={client}>
            <ProvidersSection picker />
          </QueryClientProvider>
        </LanguageContext>,
      ),
    );
    const button = host.querySelector<HTMLButtonElement>("button[data-copy-command]");
    expect(button).not.toBeNull();
    const card = button!.closest("li[aria-labelledby]");
    await act(async () => button!.click());
    expect(writeText).toHaveBeenCalledWith(claudeCommand);
    expect(button!.textContent).toBe(label);
    expect(button!.disabled).toBe(false);
    expect(card?.textContent).not.toContain(done);
    const notice = [...(card?.querySelectorAll<HTMLElement>('[role="status"]') ?? [])].find((status) => status.textContent === failed);
    expect(notice).toBeDefined();
    expect(notice?.classList.contains("sr-only")).toBe(false);
    expect(card?.querySelector("ol code")?.textContent).toBe(claudeCommand);
  } finally {
    act(() => root.unmount());
    host.remove();
    client.clear();
    writeText.mockRestore();
    vi.unstubAllGlobals();
  }
});
