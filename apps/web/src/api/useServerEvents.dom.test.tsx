// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useServerEvents } from "./useServerEvents.ts";

const sources: FakeEventSource[] = [];
class FakeEventSource {
  closed = false;
  onmessage: ((message: { data: string }) => void) | null = null;
  constructor() {
    sources.push(this);
  }
  close() {
    this.closed = true;
  }
}

afterEach(() => vi.unstubAllGlobals());

const hello = (source: FakeEventSource) => source.onmessage?.({ data: JSON.stringify({ type: "hello" }) });
const transition = (type: string, persisted: boolean) => window.dispatchEvent(Object.assign(new Event(type), { persisted }));

describe("useServerEvents", () => {
  it("fecha a conexão quando a página sai de cena e reabre, relendo tudo, quando ela volta", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("EventSource", FakeEventSource);
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const Probe = () => {
      useServerEvents();
      return null;
    };
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>));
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
});
