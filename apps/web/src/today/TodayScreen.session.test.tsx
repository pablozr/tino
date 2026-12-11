import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { sessionTitle } from "./format.ts";
import { TodayScreen } from "./TodayScreen.tsx";

const ref = { courseId: "sd", lessonId: "02-filas" };
const andamento: TodayResponse["andamento"] = { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null };
const session: NonNullable<TodayResponse["session"]> = {
  version: 1,
  date: "2026-12-11",
  source: "agent",
  rationale: "Primeiro a revisão, depois a aula nova.",
  notice: null,
  generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
  items: [
    { id: "r", kind: "recall", title: "Lembrar", minutes: 5, status: "done", lessonRef: ref, question: "O que é idempotência?", answer: "Repetir sem mudar o resultado." },
    { id: "l", kind: "lesson", title: "Filas e idempotência", subtitle: "Aula 03", minutes: 15, status: "pending", lessonRef: ref },
  ],
};

function render(today: TodayResponse) {
  const client = new QueryClient();
  client.setQueryData(queryKeys.today, today);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <TodayScreen />
    </QueryClientProvider>,
  );
}

describe("TodayScreen com a sessão do dia", () => {
  it("mostra o título pelos minutos, o motivo, os itens e o Começar", () => {
    const html = render({ session, needsInterview: false, andamento });
    expect(html).toContain(sessionTitle(20));
    expect(html).toContain("Primeiro a revisão, depois a aula nova.");
    expect(html).toContain("Filas e idempotência");
    expect(html).toContain("Começar");
    expect(html).toContain('href="#/orientador?ask=ordem"');
    expect(html).not.toContain("Começar a conversa");
    expect(html).not.toContain("O orientador está ajustando");
  });

  it("mostra o aviso da sessão e quando o orientador ainda está ajustando", () => {
    const html = render({
      session: { ...session, notice: "Sessão mais curta hoje.", generation: { ...session.generation, state: "running" } },
      needsInterview: false,
      andamento,
    });
    expect(html).toContain("Sessão mais curta hoje.");
    expect(html).toContain("O orientador está ajustando esta sessão");
  });

  it("sem item pendente, não oferece o Começar", () => {
    const html = render({ session: { ...session, items: session.items.map((item) => ({ ...item, status: "done" as const })) }, needsInterview: false, andamento });
    expect(html).toContain("Filas e idempotência");
    expect(html).not.toContain("Começar");
  });

  it("antes da entrevista, chama para a conversa em vez da sessão", () => {
    const html = render({ session, needsInterview: true, andamento });
    expect(html).toContain("O orientador ainda não te conhece.");
    expect(html).toContain("Começar a conversa");
    expect(html).not.toContain("Filas e idempotência");
  });

  it("sem aulas, diz para falar com o orientador", () => {
    const html = render({ session: { ...session, items: [] }, needsInterview: false, andamento });
    expect(html).toContain("Nenhuma aula escrita ainda.");
    expect(html).toContain("Começar a conversa");
  });
});
