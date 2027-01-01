// @vitest-environment happy-dom
// Card 501: o botão de Agora abre a revisão misturada (Now.dom.test.tsx); na lista da sessão, cada item abre a própria aula.
import type { ReviewItem, SessionItem } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { TodayScreen } from "./TodayScreen.tsx";

const review = (lessonId: string, status: "pending" | "answered" = "pending"): ReviewItem => ({
  id: lessonId, kind: "review", title: `Revisão: ${lessonId}`, minutes: 3, status: status === "pending" ? "pending" : "done",
  lessonRef: { courseId: "sd", lessonId }, cards: [{ id: "c1", kind: "texto", prompt: "q", status }],
});

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  location.hash = "#/hoje";
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function open(items: SessionItem[]) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(queryKeys.today, {
    needsInterview: false,
    andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
    session: { date: "2026-12-11", rationale: "x", notice: null, generation: { state: "done" }, items },
  });
  await act(async () => root.render(<QueryClientProvider client={client}><TodayScreen /></QueryClientProvider>));
}

it("cada item continua abrindo a própria aula", async () => {
  await open([review("01-a"), review("02-b")]);
  await act(async () => host.querySelector<HTMLElement>('[data-session-row="02-b"]')!.click());
  expect(location.hash).toBe("#/revisao/sd/02-b");
});
