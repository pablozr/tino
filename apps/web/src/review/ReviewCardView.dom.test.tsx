// @vitest-environment happy-dom
// A ordem mostrada muda; o que vai para o servidor é sempre o número original. Critérios e explicação só depois de responder.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AnswerCardRequest, AnswerCardResponse, ReviewItem } from "@tino/core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RetryCardView } from "./RetryCardView.tsx";
import { cardDraftKey, keepDraft, readDraft, resetDrafts } from "../tutor/draftStore.ts";
import { ReviewCardView } from "./ReviewCardView.tsx";

const ORDERS = [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]];
type Card = ReviewItem["cards"][number];
const choice: Card = { id: "c1", kind: "selecao", prompt: "Qual?", options: ["A", "B", "C"], status: "pending" };
const written: Card = { id: "c2", kind: "texto", prompt: "Explique.", status: "pending" };
const item: ReviewItem = { id: "r", kind: "review", title: "Revisão", minutes: 5, status: "pending", lessonRef: { courseId: "sd", lessonId: "01-a" }, cards: [choice, written] };
const EXPECTED = 2;

let root: Root;
let host: HTMLElement;
let posts: AnswerCardRequest[];
let onNext: ReturnType<typeof vi.fn<() => void>>;
let explanation: string | undefined;
let refusal: Response | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  posts = [];
  onNext = vi.fn<() => void>();
  explanation = undefined;
  refusal = undefined;
  vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as AnswerCardRequest;
    posts.push(body);
    if (refusal) return Promise.resolve(refusal);
    const { courseId, lessonId, cardId, option, text } = body;
    const correct = option === EXPECTED;
    const response: AnswerCardResponse = {
      assessment: {
        id: "a", item: { target: "card", courseId, lessonId, cardId }, answer: { ...(option ? { option } : {}), text }, answeredAt: "2026-12-11T10:00:00.000Z", elapsedMs: 1,
        ...(option
          ? { status: "corrigida", score: correct ? 100 : 0, option: { chosen: option, expected: EXPECTED, correct }, gradedBy: { by: "core" }, gradedAt: "2026-12-11T10:00:00.000Z" }
          : { status: "pendente", score: null, option: null, gradedBy: null, gradedAt: null }),
        criteria: [],
      },
      rubric: { ...(option ? { expectedOption: EXPECTED } : {}), criteria: ["Cita a cópia"], ...(explanation ? { explanation } : {}) },
    };
    return Promise.resolve(Response.json(response));
  });
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function Screen({ card, optionOrder }: { card: Card; optionOrder?: number[] | undefined }) {
  const [result, setResult] = useState<AnswerCardResponse>();
  return <ReviewCardView card={card} item={item} optionOrder={optionOrder} result={result} isLast={false} onAnswered={setResult} onNext={onNext} />;
}
let mounts = 0;
const render = (card: Card, optionOrder?: number[]) =>
  act(() => root.render(<QueryClientProvider client={new QueryClient()}><Screen key={mounts++} card={card} optionOrder={optionOrder} /></QueryClientProvider>));
const radios = () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')];
const label = (radio: Element | undefined) => radio?.querySelector("span")?.textContent;
const button = (name: RegExp) => [...host.querySelectorAll("button")].find((b) => name.test(b.textContent ?? ""))!;
const press = (key: string) => act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
const answer = async (name = /^Tenho certeza/) => {
  await act(async () => button(name).click());
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
};

it.each(ORDERS)("em qualquer ordem (%i, %i, %i) o cartão é corrigido como na ordem original", async (...order) => {
  for (const [index, original] of order.entries()) {
    for (const by of ["clique", "número"]) {
      render(choice, order);
      if (by === "clique") await act(async () => radios()[index]!.click());
      else await press(String(index + 1));
      await answer();
      expect(posts.at(-1)).toMatchObject({ option: original });
      const tagged = radios().filter((radio) => radio.textContent?.includes("Sua escolha"));
      expect(tagged.map(label)).toEqual(["ABC"[original - 1]]);
      const right = radios().filter((radio) => /· certa|Certa/.test(radio.textContent ?? ""));
      expect(right.map(label)).toEqual(["ABC"[EXPECTED - 1]]);
      expect(tagged[0] === right[0]).toBe(original === EXPECTED);
    }
  }
});

it("o envio leva a pergunta mostrada, e a recusa por pergunta trocada diz o que fazer", async () => {
  refusal = Response.json({ error: { code: "conflict", message: "A pergunta mudou." } }, { status: 409 });
  render(choice, [3, 1, 2]);
  await press("1");
  await answer();
  expect(posts).toMatchObject([{ option: 3, question: { prompt: "Qual?", options: ["A", "B", "C"] } }]);
  expect(host.querySelector('[role="alert"]')?.textContent).toBe("A pergunta mudou.");
});

it("resposta longa demais ou não salva: diz o motivo e o texto fica no campo", async () => {
  const reason = "Este texto é longo demais.";
  refusal = Response.json({ error: { code: "invalid_input", message: reason } }, { status: 400 });
  render(written);
  const box = host.querySelector("textarea")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, "texto colado");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await answer();
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(reason);
  expect(host.querySelector("textarea")?.value).toBe("texto colado");
});

it("a ordem não muda com o cartão na tela", () => {
  const view = (optionOrder: number[]) => act(() => root.render(
    <QueryClientProvider client={new QueryClient()}><ReviewCardView card={choice} item={item} optionOrder={optionOrder} result={undefined} isLast onAnswered={() => {}} onNext={onNext} /></QueryClientProvider>,
  ));
  view([3, 1, 2]);
  view([1, 2, 3]);
  expect(radios().map(label)).toEqual(["C", "A", "B"]);
});

it.each([["seleção", choice], ["texto", written]])("cartão de %s: critérios e explicação só depois de responder", async (_name, card) => {
  explanation = "A réplica é uma cópia.";
  render(card);
  if (card.options) await press("1");
  expect(host.textContent).not.toMatch(/Cita a cópia|A réplica|uma boa resposta/);
  await answer();
  expect(host.textContent).toContain("O que uma boa resposta traz");
  expect(host.textContent).toContain("Cita a cópia");
  expect(host.textContent).toContain("A réplica é uma cópia.");
  expect(onNext).not.toHaveBeenCalled();
  const next = button(/^Próximo cartão/);
  expect(document.activeElement).toBe(next);
  expect(document.getElementById(next.getAttribute("aria-describedby")!)?.textContent).toContain("Cita a cópia");
  await press("Enter");
  expect(onNext).toHaveBeenCalledOnce();
});

it("aula antiga sem explicação mostra só os critérios; Não sei também mostra", async () => {
  render(written);
  await answer(/^Não sei/);
  expect(posts).toMatchObject([{ text: "" }]);
  expect(host.textContent).toContain("Cita a cópia");
  expect(host.textContent).not.toContain("Por quê.");
});

it("a repetição usa a mesma ordem e mostra os critérios também na seleção", async () => {
  await act(async () => root.render(<RetryCardView card={choice} optionOrder={[3, 1, 2]} rubric={{ expectedOption: EXPECTED, criteria: ["Cita a cópia"] }} from={undefined} isLast onNext={onNext} />));
  expect([...host.querySelectorAll("li")].map(label)).toEqual(["C", "A", "B"]);
  expect(host.textContent).not.toContain("Cita a cópia");
  await press("Enter");
  expect([...host.querySelectorAll("li")].filter((li) => li.textContent?.includes("Certa")).map(label)).toEqual(["B"]);
  expect(host.textContent).toContain("Cita a cópia");
});

it("quem sai antes da confirmação não reencontra o rascunho da resposta aceita", async () => {
  const key = cardDraftKey(item.lessonRef, written.id);
  keepDraft(key, "A cópia assume.");
  const respond = fetch;
  let confirm = () => {};
  vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
    await new Promise<void>((resolve) => { confirm = resolve; });
    return respond(...args);
  });
  try {
    render(written);
    await answer();
    act(() => root.render(null));
    expect(readDraft(key)).toBe("A cópia assume.");
    confirm();
    await vi.waitFor(() => expect(readDraft(key)).toBe(""));
    expect(posts).toMatchObject([{ text: "A cópia assume." }]);
  } finally {
    resetDrafts();
  }
});
