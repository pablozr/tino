import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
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

const nextStep: TodayResponse["nextStep"] = {
  now: { kind: "start_lesson", lessonRef: ref, title: "Filas e idempotência", courseTitle: "Sistemas distribuídos", minutes: 15, reason: { code: "next_lesson", done: 1, total: 4 } },
  then: null,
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

describe("Agora com a sessão do dia", () => {
  it("guarda a sessão recolhida: resumo do que falta, motivo e itens", () => {
    const html = render({ session: { ...session, items: session.items.map((item) => ({ ...item, status: "pending" as const })) }, needsInterview: false, andamento, nextStep });
    expect(html).toContain("<details");
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toContain("2 itens · 20 min");
    expect(html).toContain("Primeiro a revisão, depois a aula nova.");
    expect(html).toContain('href="#/orientador?ask=ordem"');
    expect(html).not.toContain("O orientador está ajustando");
  });

  it("com um item já feito, o resumo conta só o que falta", () => {
    expect(render({ session, needsInterview: false, andamento, nextStep })).toContain("1 item · 15 min");
  });

  it("sem o passo de agora na resposta, a sessão abre à vista", () => {
    expect(render({ session, needsInterview: false, andamento })).toMatch(/<details[^>]* open/);
  });

  it("\"Por que essa ordem?\" usa a classe de link (cor de link e sublinhado), não a de texto cinza (card 241)", () => {
    const html = render({ session, needsInterview: false, andamento, nextStep });
    expect(html).toMatch(/<a href="#\/orientador\?ask=ordem" class="[^"]*whyLink[^"]*">Por que essa ordem\?<\/a>/);
  });

  it("mostra o aviso da sessão e quando o orientador ainda está ajustando", () => {
    const html = render({
      session: { ...session, notice: "Sessão mais curta hoje.", generation: { ...session.generation, state: "running" } },
      needsInterview: false,
      andamento,
      nextStep,
    });
    expect(html).toContain("Sessão mais curta hoje.");
    expect(html).toContain("O orientador está ajustando esta sessão");
  });

  it("sem aulas, não mostra a sessão", () => {
    expect(render({ session: { ...session, items: [] }, needsInterview: false, andamento, nextStep })).not.toContain("<details");
  });

  describe("próxima revisão", () => {
    const nextReview = { date: "2099-01-15", cards: 3 };
    const allDone = { ...session, items: session.items.map((item) => ({ ...item, status: "done" as const })) };

    it("com a sessão toda feita, diz quando é a próxima revisão", () => {
      const html = render({ session: allDone, needsInterview: false, andamento, nextReview, nextStep });
      expect(html).toContain("Próxima revisão: ");
      expect(html).toContain("com 3 cartões.");
    });

    it("com item pendente, não mostra a próxima revisão", () => {
      expect(render({ session, needsInterview: false, andamento, nextReview, nextStep })).not.toContain("Próxima revisão");
    });

    it("sem sessão, mostra a próxima revisão", () => {
      expect(render({ session: null, needsInterview: true, andamento, nextReview, nextStep })).toContain("Próxima revisão: ");
    });

    it("sem cartões, não fala de revisão", () => {
      expect(render({ session: allDone, needsInterview: false, andamento, nextReview: null, nextStep })).not.toContain("Próxima revisão");
    });
  });
});
