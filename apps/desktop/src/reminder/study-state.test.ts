import { expect, it, vi } from "vitest";
import { readStudyState } from "./study-state";

const now = new Date(2027, 0, 2, 19, 0);
const review = (status: string, ...cards: Array<[string, string]>) =>
  ({ kind: "review", status, cards: cards.map(([kind, cardStatus]) => ({ kind, status: cardStatus })) });

function server(today: { items?: unknown[]; nextReview?: unknown; studied?: boolean; sessionDate?: string }, activity: Array<string | null> = []) {
  return vi.fn(async (url: string, _init?: RequestInit) => Response.json(url.endsWith("/api/overview")
    ? { courses: activity.map((lastActivityAt) => ({ lastActivityAt })) }
    : {
      session: today.items ? { items: today.items } : null,
      andamento: { last14: [true, today.studied ?? false] },
      nextReview: today.nextReview ?? null,
    }));
}

it("com a sessão montada, conta os cartões por responder das revisões pendentes", async () => {
  const fetch = server({ items: [
    review("pending", ["selecao", "pending"], ["texto", "pending"], ["texto", "answered"]),
    review("skipped", ["texto", "pending"]),
    { kind: "lesson", status: "pending" },
  ] });
  // Um cartão respondido já é estudo.
  expect(await readStudyState(fetch, 47821, now)).toEqual({ pending: 2, minutes: 3, studiedToday: true });
});

it("sem sessão, conta o que vence até hoje", async () => {
  const fetch = server({ nextReview: { date: "2027-01-02", cards: 7 } });
  expect(await readStudyState(fetch, 47821, now)).toEqual({ pending: 7, minutes: 7, studiedToday: false });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(["http://127.0.0.1:47821/api/today", "http://127.0.0.1:47821/api/overview"]);
  expect(fetch.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
});

it.each([
  ["revisão só amanhã", { nextReview: { date: "2027-01-03", cards: 7 } }, [], { pending: 0, minutes: 0, studiedToday: false }],
  ["item feito hoje", { studied: true, nextReview: { date: "2027-01-02", cards: 1 } }, [], { pending: 1, minutes: 1, studiedToday: true }],
  ["aula concluída fora da sessão", { nextReview: { date: "2027-01-02", cards: 1 } }, [null, now.toISOString()], { pending: 1, minutes: 1, studiedToday: true }],
  ["atividade de ontem", { nextReview: { date: "2027-01-02", cards: 1 } }, [new Date(2027, 0, 1, 23, 0).toISOString()], { pending: 1, minutes: 1, studiedToday: false }],
] as const)("%s", async (_name, today, activity, expected) => {
  expect(await readStudyState(server(today, [...activity]), 47821, now)).toEqual(expected);
});

it.each([
  ["fora do ar", async () => { throw new Error("ECONNREFUSED"); }],
  ["erro HTTP", async () => new Response("{}", { status: 500 })],
  ["corpo que não é JSON", async () => new Response("<html>")],
  ["formato inesperado", async () => Response.json({ ok: true })],
])("servidor %s: nada a dizer", async (_name, fetch) => {
  expect(await readStudyState(fetch, 47821, now)).toBeNull();
});
