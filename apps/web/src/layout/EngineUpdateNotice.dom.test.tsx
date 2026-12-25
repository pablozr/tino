// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EngineUpdateNotice } from "./EngineUpdateNotice.tsx";

const claude = { engineId: "claude", installed: "2.1.9", latest: "2.1.10" };
const codex = { engineId: "codex", installed: "0.179.0", latest: "0.180.0" };
let root: Root;
let host: HTMLElement;
let answerPost: () => Response;
const posts: unknown[] = [];

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  posts.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return Response.json({ updates: [claude, codex] });
    posts.push(JSON.parse(String(init.body)));
    return answerPost();
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<QueryClientProvider client={new QueryClient()}><EngineUpdateNotice /></QueryClientProvider>));
  await vi.waitFor(() => act(async () => expect(host.textContent).toContain("Codex")));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const click = (label: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === label)?.click());

it("mostra um pop-up por provedor e atualiza só o que a pessoa clicou", async () => {
  expect(host.textContent).toContain("Nova versão do Claude CodeDa 2.1.9 para a 2.1.10.");
  expect(posts).toEqual([]);
  answerPost = () => Response.json({ updates: [codex] });
  await click("Atualizar agora");
  await vi.waitFor(() => act(async () => expect(host.textContent).toContain("Claude Code atualizado.")));
  expect(posts).toEqual([{ engineId: "claude" }]);
  expect(host.textContent).not.toContain("Nova versão do Claude Code");
  expect(host.textContent).toContain("Nova versão do Codex");
});

it("explica a falha e deixa tentar de novo", async () => {
  answerPost = () => Response.json({ error: { code: "upstream_failed", message: "x" } }, { status: 502 });
  await click("Atualizar agora");
  await vi.waitFor(() => act(async () => expect(host.textContent).toContain("Não deu para atualizar.")));
  expect(host.querySelector("button")?.textContent).toBe("Atualizar agora");
});

it("Depois fecha só aquele pop-up", async () => {
  await click("Depois");
  expect(host.textContent).not.toContain("Claude Code");
  expect(host.textContent).toContain("Codex");
});
