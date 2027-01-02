// @vitest-environment happy-dom
// Card 395: correção com o login vencido mostra o que falta, tenta de novo e corrige sem reiniciar o app.
import type { Assessment, EnginesResponse, LessonResponse, SubmitExerciseResponse, TodayResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { LessonScreen } from "./LessonScreen.tsx";

const ref = { courseId: "sd", lessonId: "03-filas" };
const lesson: LessonResponse = {
  courseId: ref.courseId,
  courseTitle: "Sistemas distribuídos",
  fileName: "03-filas.md",
  filePath: "C:/cofre-ficticio/estudos/sd/03-filas.md",
  completedAt: null,
  exerciseResult: null,
  lesson: {
    id: "03-filas",
    title: "Filas e idempotência",
    summary: "por que reprocessar não pode cobrar duas vezes",
    objective: "Escolher uma estratégia de entrega segura.",
    minutes: 15,
    explanation: "Texto da explicação.",
    example: "Um exemplo curto.",
    exercise: { kind: "explicar", prompt: "Explique por que a fila não pode cobrar duas vezes." },
  },
};
const today: TodayResponse = {
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  session: null,
};
const engines: EnginesResponse = {
  engines: [
    { id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }] },
    { id: "codex", name: "Codex", status: "not_installed", loginStatus: "unknown", pilot: false, models: [{ id: "gpt-6.2-sol", efforts: ["default"] }] },
  ],
};
const rubric = { criteria: ["Explica a idempotência"], explanation: "Repetir com a mesma chave não repete o efeito." };
const answerText = "Porque a chave de idempotência evita repetir o efeito.";
const pending: Assessment = {
  id: "sd/03-filas#exercise@2026-12-16T10:00:00.000Z",
  item: { target: "exercise", ...ref },
  answer: { text: answerText, confidence: "certeza" },
  answeredAt: "2026-12-16T10:00:00.000Z",
  elapsedMs: 1200,
  status: "pendente",
  score: null,
  option: null,
  criteria: [],
  gradedBy: null,
  gradedAt: null,
};
const graded: Assessment = {
  ...pending,
  status: "corrigida",
  score: 100,
  criteria: [{ criterion: "Explica a idempotência", verdict: "atendido", evidence: "chave de idempotência", justification: "Explica o efeito repetido." }],
  gradedBy: { by: "grader", model: "claude-sonnet-5-5", runId: "run-1" },
  gradedAt: "2026-12-16T10:00:02.000Z",
};

let root: Root;
let host: HTMLElement;
let attempts: { body: unknown }[];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  attempts = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const path = raw.replace(/^https?:\/\/[^/]+/, "");
    if (path === "/api/courses/sd/lessons/03-filas/exercise" && init?.method === "POST") {
      attempts.push({ body: JSON.parse(String(init.body)) });
      const response: SubmitExerciseResponse = attempts.length === 1 ? { assessment: pending, rubric, gradingError: "auth" } : { assessment: graded, rubric };
      return Response.json(response);
    }
    return Response.json({}, { status: 404 });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

it("enquanto corrige, não diz que falhou nem entrega a resposta antes da pergunta sobre o raciocínio", async () => {
  const choice: LessonResponse = { ...lesson, lesson: { ...lesson.lesson, exercise: { kind: "decidir", prompt: "O quê?", options: ["Aprovar", "Bloquear"] } } };
  const option = { chosen: 1, expected: 2, correct: false };
  const answer = { option: 1, text: answerText, confidence: "certeza" as const };
  const expected = { ...rubric, expectedOption: 2 };
  const question = "E se a fila repetir a mensagem?";
  let finish!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
    init?.method === "POST" ? new Promise<Response>((resolve) => { finish = resolve; }) : Promise.resolve(Response.json({}, { status: 404 }))));
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  const key = [...queryKeys.lesson, ref.courseId, ref.lessonId];
  client.setQueryData(key, choice);
  client.setQueryData(queryKeys.today, today);
  client.setQueryData(queryKeys.engines, engines);
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  act(() => root.render(<LanguageContext value="pt"><QueryClientProvider client={client}><LessonScreen courseId={ref.courseId} lessonId={ref.lessonId} fromToday={false} /></QueryClientProvider></LanguageContext>));
  const exercise = host.querySelector("#exercicio")!;
  const box = exercise.querySelector("textarea")!;
  act(() => {
    exercise.querySelector<HTMLElement>('[role="radio"]')!.click();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box, answerText);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => Array.from(exercise.querySelectorAll("button")).find((button) => button.textContent?.includes("Tenho certeza"))!.click());

  // O servidor grava a resposta antes de corrigir, e a tela a relê com a correção ainda em curso.
  act(() => client.setQueryData(key, { ...choice, exerciseResult: { assessment: { ...pending, answer, option }, rubric: expected } }));
  await flush();
  expect(exercise.querySelector('[role="status"]')?.textContent).toContain("Corrigindo…");
  // No lugar dos botões que o aluno acabou de usar: acima das opções, ficaria fora da tela.
  expect(exercise.lastElementChild?.getAttribute("role")).toBe("status");
  for (const leak of ["Correção pendente", "não terminou", "Opção errada", "Certa", "Sua escolha", "Resposta esperada"]) expect(exercise.textContent).not.toContain(leak);

  const steps = [{ quote: answerText, gap: "a fila pode repetir" }];
  await act(async () => finish(Response.json({ assessment: { ...graded, answer, option, score: 50, followUp: { steps, question } }, rubric: expected })));
  await flush();
  expect(exercise.textContent).toContain(question);
  expect(exercise.textContent).not.toContain("Corrigindo…");
  expect(exercise.textContent).not.toContain("Sua escolha");
  expect(document.activeElement?.tagName).toBe("TEXTAREA");
});

it("correção com login vencido explica, tenta de novo depois do login e mostra a nota sem reiniciar", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], lesson);
  client.setQueryData(queryKeys.today, today);
  client.setQueryData(queryKeys.engines, engines);
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  act(() => root.render(<LanguageContext value="pt"><QueryClientProvider client={client}><LessonScreen courseId={ref.courseId} lessonId={ref.lessonId} fromToday={false} /></QueryClientProvider></LanguageContext>));
  const main = host;
  const exercise = main.querySelector("#exercicio")!;
  const box = exercise.querySelector("textarea")!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(box, answerText);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const confidence = Array.from(exercise.querySelectorAll("button")).find((button) => button.textContent?.includes("Tenho certeza"))!;
  await act(async () => {
    confidence.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  await flush();

  expect(attempts).toHaveLength(1);
  expect(attempts[0]?.body).toMatchObject({ text: answerText, confidence: "certeza" });
  expect(exercise.textContent).toContain("Correção pendente");
  expect(exercise.textContent).toContain("Entre na sua conta do Claude Code para continuar.");
  expect(exercise.textContent).toContain("claude auth login");
  expect(exercise.textContent).toContain("instale o Claude Code: no PowerShell, execute irm https://claude.ai/install.ps1 | iex e repita o passo 2.");
  const retry = Array.from(exercise.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Tentar de novo");
  expect(retry).not.toBeUndefined();

  // Depois de autenticar de novo, o mesmo botão tenta a correção com a resposta já guardada.
  await act(async () => {
    retry?.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  await flush();
  expect(attempts).toHaveLength(2);
  expect(attempts[1]?.body).toMatchObject({ text: answerText, confidence: "certeza", elapsedMs: 1200 });
  expect(exercise.textContent).toContain("Corrigida");
  expect(exercise.textContent).not.toContain("Correção pendente");
  expect(exercise.textContent).not.toContain("Entre na sua conta do Claude Code");
  expect(exercise.textContent).toContain("Explica a idempotência");
});

it("conclusão que não salvou diz o motivo e deixa o aluno na aula", async () => {
  const reason = 'O Tino não terminou de salvar: o arquivo "progresso.json" está em uso por outro programa.';
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code: "storage_failed", message: reason } }, { status: 503 })));
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], { ...lesson, exerciseResult: { assessment: graded, rubric } });
  client.setQueryData(queryKeys.today, today);
  client.setQueryData(queryKeys.engines, engines);
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  const before = location.hash;
  act(() => root.render(<LanguageContext value="pt"><QueryClientProvider client={client}><LessonScreen courseId={ref.courseId} lessonId={ref.lessonId} fromToday={false} /></QueryClientProvider></LanguageContext>));
  await act(async () => [...host.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Concluir aula")!.click());
  await flush();
  expect(host.querySelector("[role='alert']")?.textContent).toBe(reason);
  expect(location.hash).toBe(before);
});
