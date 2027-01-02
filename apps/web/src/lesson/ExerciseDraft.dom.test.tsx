// @vitest-environment happy-dom
// Rascunho do exercício: sobrevive a sair da aula, fica se o envio falha e some depois do envio.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Assessment } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetDrafts } from "../tutor/draftStore.ts";
import { Exercise } from "./Exercise.tsx";

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let answer: (response: Response) => void;

const assessment: Assessment = {
  id: "sd/01#exercise@2026-01-01T10:00:00.000Z",
  item: { target: "exercise", courseId: "sd", lessonId: "01-a" },
  answer: { option: 2, text: "porque sim" },
  answeredAt: "2026-01-01T10:00:00.000Z",
  elapsedMs: 1,
  status: "pendente",
  score: null,
  option: null,
  criteria: [],
  gradedBy: null,
  gradedAt: null,
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => (answer = resolve)));
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  resetDrafts();
  vi.unstubAllGlobals();
});

const render = (lessonId: string | null = "01-a") =>
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        {lessonId ? <Exercise key={lessonId} courseId="sd" lessonId={lessonId} exercise={{ kind: "decidir", prompt: "O quê?", options: ["A", "B"], answerLabel: "Por quê" }} result={null} /> : null}
      </QueryClientProvider>,
    ),
  );
const field = () => host.querySelector("textarea")!;
const chosen = () => host.querySelector('[role="radio"][aria-checked="true"]')?.textContent;
const fill = () =>
  act(() => {
    host.querySelectorAll<HTMLButtonElement>('[role="radio"]')[1]!.click();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field(), "porque sim");
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const wait = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
const send = async () => {
  await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Tenho certeza"))!.click());
  await wait();
};
const expectDraft = (text: string, option: string | undefined) => {
  expect(field().value).toBe(text);
  expect(chosen()?.charAt(0)).toBe(option);
};

it("texto e opção voltam ao reabrir a aula, sem vazar para outra", () => {
  render();
  fill();
  render("02-b");
  expectDraft("", undefined);
  render();
  expectDraft("porque sim", "B");
});

it("falha no envio mantém o rascunho", async () => {
  render();
  fill();
  await send();
  await act(async () => answer(new Response("{}", { status: 500 })));
  await wait();
  expectDraft("porque sim", "B");
  render(null);
  render();
  expectDraft("porque sim", "B");
});

const failure = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });
const REASON = 'O Tino não terminou de salvar: o arquivo "revisao.json" está em uso por outro programa.';

it("diz por que não salvou, e só usa a frase geral quando o servidor não sabe", async () => {
  render();
  fill();
  await send();
  await act(async () => answer(failure(503, "storage_failed", REASON)));
  await wait();
  expect(host.querySelector("[role='alert']")?.textContent).toBe(REASON);
  expectDraft("porque sim", "B");

  await send();
  await act(async () => answer(failure(500, "internal", "erro interno")));
  await wait();
  expect(host.querySelector("[role='alert']")?.textContent).toBe("Não foi possível enviar a resposta. Tente de novo.");
  expectDraft("porque sim", "B");
});

it("não pede para tentar de novo quando a resposta já aparece salva e corrigida", async () => {
  render();
  fill();
  await send();
  await act(async () => answer(failure(503, "storage_failed", REASON)));
  await wait();
  const graded: Assessment = { ...assessment, status: "corrigida", score: 100, gradedBy: { by: "core" }, gradedAt: assessment.answeredAt };
  await act(async () => root.render(
    <QueryClientProvider client={client}>
      <Exercise key="01-a" courseId="sd" lessonId="01-a" exercise={{ kind: "decidir", prompt: "O quê?", options: ["A", "B"] }} result={{ assessment: graded, rubric: { criteria: ["c"] } }} />
    </QueryClientProvider>,
  ));
  expect(host.textContent).toContain("Corrigida");
  expect(host.querySelector("[role='alert']")).toBeNull();
});

it("resposta à pergunta de continuação longa demais: diz o motivo e o texto fica no campo", async () => {
  const asked: Assessment = { ...assessment, status: "corrigida", score: 50, gradedBy: { by: "core" }, gradedAt: assessment.answeredAt, followUp: { steps: [], question: "E por quê?" } };
  await act(async () => root.render(
    <QueryClientProvider client={client}>
      <Exercise courseId="sd" lessonId="01-a" exercise={{ kind: "decidir", prompt: "O quê?" }} result={{ assessment: asked, rubric: { criteria: ["c"] } }} />
    </QueryClientProvider>,
  ));
  const box = () => host.querySelector("textarea")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box(), "resposta longa");
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => host.querySelector<HTMLButtonElement>("section section button")!.click());
  await wait();
  await act(async () => answer(failure(400, "invalid_input", "Este texto é longo demais.")));
  await wait();
  expect(host.querySelector("[role='alert']")?.textContent).toBe("Este texto é longo demais.");
  expect(box().value).toBe("resposta longa");
});

it("envio bem-sucedido limpa o rascunho, mesmo se o aluno saiu da aula antes da resposta", async () => {
  render();
  fill();
  await send();
  render(null);
  await act(async () => answer(Response.json({ assessment, rubric: { criteria: ["c"] } })));
  await wait();
  render();
  expectDraft("", undefined);
});
