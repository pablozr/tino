// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "./LanguageProvider.tsx";
import { useMessages } from "./language.ts";

function Greeting() {
  return <p>{useMessages({ pt: "Olá", en: "Hello" })}</p>;
}

let unmount = () => {};

function render(ui = <LanguageProvider><Greeting /></LanguageProvider>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>));
  unmount = () => {
    act(() => root.unmount());
    client.clear();
  };
  return host;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
});

afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
});

it("começa em português, passa ao idioma do servidor e o lembra para a próxima abertura", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ language: "en" })));
  const host = render();
  expect(host.textContent).toBe("Olá");
  expect(document.documentElement.lang).toBe("pt-BR");

  await vi.waitFor(() => act(async () => expect(host.textContent).toBe("Hello")));
  expect(document.documentElement.lang).toBe("en-US");

  unmount();
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  expect(render().textContent).toBe("Hello");
});

it("fica em português quando o servidor falha ou o valor guardado não vale", async () => {
  localStorage.setItem("tino-language", "fr");
  const fetch = vi.fn(async () => new Response("erro", { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  const host = render();
  await act(async () => {});
  expect(fetch).toHaveBeenCalled();
  expect(host.textContent).toBe("Olá");
});

it("sem provedor vale o português", () => {
  expect(render(<Greeting />).textContent).toBe("Olá");
});
