import { expect, it, vi } from "vitest";
import { readRoutineDays, readStudyState } from "./study-state";

const now = new Date(2027, 0, 2, 19, 0);
const review = (status: string, ...cards: Array<[string, string]>) =>
  ({ kind: "review", status, cards: cards.map(([kind, cardStatus]) => ({ kind, status: cardStatus })) });

function server(today: { items?: unknown[]; nextReview?: unknown; studied?: boolean; nextStep?: unknown }, activity: Array<string | null> = []) {
  return vi.fn(async (url: string, _init?: RequestInit) => Response.json(url.endsWith("/api/overview")
    ? { courses: activity.map((lastActivityAt) => ({ lastActivityAt })) }
    : {
      session: today.items ? { items: today.items } : null,
      andamento: { last14: [true, today.studied ?? false] },
      nextReview: today.nextReview ?? null,
      nextStep: today.nextStep,
    }));
}

it("com a sessão montada, conta os cartões por responder das revisões pendentes", async () => {
  const fetch = server({ items: [
    review("pending", ["selecao", "pending"], ["texto", "pending"], ["texto", "answered"]),
    review("skipped", ["texto", "pending"]),
    { kind: "lesson", status: "pending" },
  ] });
  // Um cartão respondido já é estudo.
  expect(await readStudyState(fetch, 47821, now)).toEqual({ pending: 2, minutes: 3, lesson: false, studiedToday: true });
});

it("sem sessão, conta o que vence até hoje", async () => {
  const fetch = server({ nextReview: { date: "2027-01-02", cards: 7 } });
  expect(await readStudyState(fetch, 47821, now)).toEqual({ pending: 7, minutes: 7, lesson: false, studiedToday: false });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(["http://127.0.0.1:47821/api/today", "http://127.0.0.1:47821/api/overview"]);
  expect(fetch.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
});

it.each([
  ["revisão só amanhã", { nextReview: { date: "2027-01-03", cards: 7 } }, [], { pending: 0, minutes: 0, lesson: false, studiedToday: false }],
  ["item feito hoje", { studied: true, nextReview: { date: "2027-01-02", cards: 1 } }, [], { pending: 1, minutes: 1, lesson: false, studiedToday: true }],
  ["aula concluída fora da sessão", { nextReview: { date: "2027-01-02", cards: 1 } }, [null, now.toISOString()], { pending: 1, minutes: 1, lesson: false, studiedToday: true }],
  ["atividade de ontem", { nextReview: { date: "2027-01-02", cards: 1 } }, [new Date(2027, 0, 1, 23, 0).toISOString()], { pending: 1, minutes: 1, lesson: false, studiedToday: false }],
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

it.each([
  ["agora", { now: { kind: "start_lesson" }, then: null }, true],
  ["reler uma aula", { now: { kind: "revisit_lesson" }, then: null }, true],
  ["depois da revisão", { now: { kind: "review" }, then: { kind: "prepare_lesson" } }, true],
  ["nenhuma", { now: { kind: "choose_direction" }, then: null }, false],
])("aula à espera: %s", async (_name, nextStep, lesson) => {
  expect(await readStudyState(server({ nextStep }), 47821, now)).toMatchObject({ lesson });
});

it("lê os dias da rotina; resposta inesperada é falha, não rotina vazia", async () => {
  const fetch = vi.fn(async (_url: string) => Response.json({ routine: { version: 1, days: [{ weekday: 1, cue: null, time: "19:30", minutes: 25 }] }, revision: "r", issue: null }));
  expect(await readRoutineDays(fetch, 47821)).toEqual([{ weekday: 1, time: "19:30" }]);
  expect(fetch.mock.calls[0]?.[0]).toBe("http://127.0.0.1:47821/api/routine");
  await expect(readRoutineDays(async () => Response.json({ ok: true }), 47821)).rejects.toThrow();
  await expect(readRoutineDays(async () => new Response("{}", { status: 500 }), 47821)).rejects.toThrow("HTTP 500");
});
