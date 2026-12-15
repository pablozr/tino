// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageProvider } from "../language/LanguageProvider.tsx";
import { LanguageSection } from "./LanguageSection.tsx";

let client: QueryClient;
let host: HTMLElement;
let unmount = () => {};
let saved = "pt";
let failSave = false;

const radio = (language: string) => host.querySelector<HTMLInputElement>(`input[value="${language}"]`);
const title = () => host.querySelector("h2")?.textContent;

async function choose(language: string) {
  await act(async () => radio(language)?.click());
}

beforeEach(async () => {
  saved = "pt";
  failSave = false;
  localStorage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      if (failSave) return new Response("erro", { status: 500 });
      saved = JSON.parse(String(init.body)).language;
    }
    return Response.json({ language: saved });
  }));
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  unmount = () => {
    act(() => root.unmount());
    host.remove();
    client.clear();
  };
  await act(async () => root.render(
    <QueryClientProvider client={client}><LanguageProvider><LanguageSection /></LanguageProvider></QueryClientProvider>,
  ));
});

afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
});

it("troca para inglês e volta ao português na hora, gravando a escolha no servidor", async () => {
  client.setQueryData(queryKeys.today, {});
  client.setQueryData(queryKeys.engines, {});
  expect(title()).toBe("Idioma");
  expect(radio("pt")?.checked).toBe(true);

  await choose("en");
  await vi.waitFor(() => expect(title()).toBe("Language"));
  expect(saved).toBe("en");
  expect(radio("en")?.checked).toBe(true);
  expect(document.documentElement.lang).toBe("en-US");
  // As respostas do servidor também têm texto no idioma, então são lidas de novo.
  expect(client.getQueryState(queryKeys.today)?.isInvalidated).toBe(true);
  expect(client.getQueryState(queryKeys.engines)?.isInvalidated).toBe(false);

  await choose("pt");
  await vi.waitFor(() => expect(title()).toBe("Idioma"));
  expect(saved).toBe("pt");
  expect(radio("pt")?.checked).toBe(true);
  expect(document.documentElement.lang).toBe("pt-BR");
});

it("se a gravação falhar, continua no idioma atual e avisa", async () => {
  failSave = true;
  await choose("en");
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toBe("Não deu para trocar o idioma. Tente de novo."));
  expect(title()).toBe("Idioma");
  expect(radio("pt")?.checked).toBe(true);
});
