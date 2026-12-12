// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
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
