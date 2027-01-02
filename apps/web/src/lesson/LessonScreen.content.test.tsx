import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { LessonResponse, TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { LessonScreen } from "./LessonScreen.tsx";

const ref = { courseId: "sd", lessonId: "03-filas" };
const lesson: LessonResponse = {
  courseId: "sd",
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
    explanation: "Texto da explicação.\n\n### Entrega ao menos uma vez\n\nDetalhe.",
    example: "Um exemplo curto.",
    exercise: { kind: "decidir", prompt: "O que você coloca no consumidor?", options: ["Nada", "Uma chave de idempotência"] },
    check: { question: "O que torna um consumidor idempotente?", answer: "Repetir deixa o mesmo estado." },
  },
};

const today: TodayResponse = {
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  session: {
    version: 1,
    date: "2026-12-11",
    source: "agent",
    rationale: "Aula nova.",
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: [
      { id: "a", kind: "lesson", title: "Consistência", minutes: 10, status: "done", lessonRef: { courseId: "sd", lessonId: "02-consistencia" } },
      { id: "b", kind: "lesson", title: "Filas e idempotência", minutes: 15, status: "pending", lessonRef: ref },
    ],
  },
};

function render(fromToday: boolean, language: "pt" | "en" = "pt", data: LessonResponse = lesson) {
  const client = new QueryClient();
  client.setQueryData([...queryKeys.lesson, ref.courseId, ref.lessonId], data);
  client.setQueryData(queryKeys.today, today);
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <LessonScreen courseId={ref.courseId} lessonId={ref.lessonId} fromToday={fromToday} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

describe("LessonScreen com a aula carregada", () => {
  it("mostra curso, número, título, objetivo, explicação, exercício e check", () => {
    const html = render(false);
    expect(html).toContain("Sistemas distribuídos");
    expect(html).toContain("03 · Filas e idempotência");
    expect(html).toContain("<h1");
    expect(html).toContain("Escolher uma estratégia de entrega segura.");
    expect(html).toContain("Entrega ao menos uma vez");
    expect(html).toContain("O que você coloca no consumidor?");
    expect(html).toContain("O que torna um consumidor idempotente?");
    expect(html).not.toContain("03-filas.md");
  });

  it("diz qual erro a aula retoma só quando ele vem na resposta", () => {
    const html = render(false, "pt", { ...lesson, resumes: { label: "acha que a fila entrega uma vez só", lessonId: "02-consistencia" } });
    expect(html).toContain("Retoma um erro da aula 02: ");
    expect(html).toContain("acha que a fila entrega uma vez só");
    expect(render(false, "pt", { ...lesson, resumes: { lessonId: "02-consistencia" } })).toContain("Retoma um erro da aula 02.");
    expect(render(false)).not.toContain("Retoma");
  });

  it("fora da sessão do dia não mostra os passos", () => {
    const html = render(false);
    expect(html).not.toContain("Passo ");
    expect(html).not.toContain('role="progressbar"');
  });

  it("vindo do Hoje, mostra em que passo da sessão está", () => {
    const html = render(true);
    expect(html).toContain("Passo 2 de 2");
    expect(html).toContain('aria-label="Progresso da sessão"');
    expect(html).toContain('aria-valuenow="1"');
  });

  it("aula com partes próprias não conta também os passos da sessão", () => {
    const steps = [{ id: "um", title: "Primeiro", text: "Texto.", check: { question: "?", options: [{ text: "a", correct: true }], why: "porque" }, secondCase: { question: "?", options: [{ text: "b", correct: true }], why: "porque" } }];
    const html = render(true, "pt", { ...lesson, stepOrders: { um: { check: [1], second: [1] } }, lesson: { ...lesson.lesson, steps } });
    expect(html).toContain("Parte 1 de 1");
    expect(html).not.toContain("Passo 2 de 2");
    expect(html).toContain('aria-label="Progresso da sessão"');
  });

  it("antes de responder o exercício, não oferece concluir a aula", () => {
    expect(render(false)).not.toContain("Concluir aula");
  });

  it("em inglês mostra passos, índice, tipo de exercício e rótulos da aula em inglês", () => {
    const html = render(true, "en");
    expect(html).toContain("Step 2 of 2");
    expect(html).toContain('aria-label="Session progress"');
    expect(html).toContain('aria-valuenow="1"');
    expect(html).toContain("In this lesson");
    expect(html).toContain("Ask about this lesson");
    expect(html).toContain("Exercise: Decide");
    expect(html).toContain("Example");
    expect(html).toContain("Check");
    expect(html).not.toContain("Passo 2 de 2");
  });
});
