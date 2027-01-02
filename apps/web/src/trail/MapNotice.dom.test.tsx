// @vitest-environment happy-dom
// A montagem do mapa roda no servidor: o aviso mostra o que ele diz, também depois de recarregar.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TrailResponse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { MapNotice } from "./MapNotice.tsx";
import { useTrail } from "./useTrail.ts";

let root: Root;
let host: HTMLElement;
let trail: TrailResponse;
let posts: string[];
const unmapped: TrailResponse = { courseId: "sd", title: "Sistemas", mapped: "none", units: [], next: null };

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  trail = unmapped;
  posts = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace(/^https?:\/\/[^/]+/, "");
    if ((init?.method ?? "GET") === "GET") return Response.json(trail);
    posts.push(path);
    if (path.endsWith("/stop")) trail = unmapped;
    return new Response(null, { status: 204 });
  });
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function Notice() {
  const data = useTrail("sd").data;
  return data ? <MapNotice courseId="sd" mapped="none" server={data.build} /> : null;
}

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  await act(async () => root.render(<LanguageContext value="pt"><QueryClientProvider client={client}><Notice /></QueryClientProvider></LanguageContext>));
  await settle();
}
const click = async () => {
  await act(async () => host.querySelector("button")?.click());
  await settle();
};

it("com o mapa sendo montado no servidor, diz isso e oferece cancelar", async () => {
  trail = { ...unmapped, build: { state: "running", error: null } };
  await open();
  expect(host.querySelector("[role='status']")?.textContent).toContain("Montando o mapa.");
  expect(host.querySelector("button")?.textContent).toBe("Cancelar");
  await click();
  expect(posts).toEqual(["/api/courses/sd/trail/build/stop"]);
  expect(host.querySelector("button")?.textContent).toBe("Montar o mapa");
});

it("mostra a falha que o servidor guardou e deixa tentar de novo", async () => {
  trail = { ...unmapped, build: { state: "failed", error: "Sem conexão com o Claude." } };
  await open();
  expect(host.querySelector("[role='alert']")?.textContent).toBe("Sem conexão com o Claude.");
  expect(host.querySelector("button")?.textContent).toBe("Tentar de novo");
  await click();
  expect(posts).toEqual(["/api/courses/sd/trail/build"]);
});
