// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useServerEvents } from "./useServerEvents.ts";

const sources: FakeEventSource[] = [];
class FakeEventSource {
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  constructor() {
    sources.push(this);
  }
  close() {
    this.closed = true;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  sources.length = 0;
});

async function mount() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("EventSource", FakeEventSource);
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const state = { connected: false, stalled: false };
  const Probe = () => {
    Object.assign(state, useServerEvents());
    return null;
  };
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>));
  return { root, invalidate, state };
}

const look = (state: "visible" | "hidden") => act(async () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
});

const hello = (source: FakeEventSource) => source.onmessage?.({ data: JSON.stringify({ type: "hello" }) });
const transition = (type: string, persisted: boolean) => window.dispatchEvent(Object.assign(new Event(type), { persisted }));

describe("useServerEvents", () => {
  it("fecha a conexão quando a página sai de cena e reabre, relendo tudo, quando ela volta", async () => {
    const { root, invalidate } = await mount();
    hello(sources[0]!);

    await act(async () => void transition("pagehide", true));
    expect(sources[0]!.closed).toBe(true);

    await act(async () => void transition("pageshow", true));
    expect(sources).toHaveLength(2);
    hello(sources[1]!);
    expect(invalidate).toHaveBeenCalledTimes(1);

    await act(async () => root.unmount());
    expect(sources[1]!.closed).toBe(true);
  });

  // O navegador só dá 6 conexões por servidor, somando as abas.
  it("aba escondida solta a conexão sem dizer que caiu, e ao voltar relê só o que vem dos estudos", async () => {
    const { root, invalidate, state } = await mount();
    await act(async () => sources[0]!.onopen?.());
    hello(sources[0]!);

    await look("hidden");
    expect(sources[0]!.closed).toBe(true);
    expect(state.connected).toBe(true);

    await look("visible");
    expect(sources).toHaveLength(2);
    hello(sources[1]!);
    const keys = invalidate.mock.calls.map(([filter]) => filter?.queryKey?.[0]);
    expect(keys).toEqual(expect.arrayContaining(["today", "overview", "lesson", "directions", "conversation"]));
    expect(keys).not.toContain("engine-updates");
    expect(keys).not.toContain(undefined);
    await act(async () => root.unmount());
  });

  it("aba aberta em segundo plano só conecta, e só acusa servidor parado, depois de aparecer", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const { root, state } = await mount();
    await act(async () => void vi.advanceTimersByTime(60_000));
    expect(sources).toHaveLength(0);
    expect(state.stalled).toBe(false);

    await look("visible");
    expect(sources).toHaveLength(1);
    await act(async () => void vi.advanceTimersByTime(10_000));
    expect(state.stalled).toBe(true);
    await act(async () => root.unmount());
  });
});
