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
    const html = render({ session: { ...session, items: session.items.map((item) => ({ ...item, status: "pending" as const })) }, needsInterview: false, andamento });
    expect(html).toContain(sessionTitle(20, "pt"));
    expect(html).toContain("Primeiro a revisão, depois a aula nova.");
    expect(html).toContain("Filas e idempotência");
    expect(html).toContain("Começar");
    expect(html).toContain('href="#/orientador?ask=ordem"');
    expect(html).not.toContain("Começar a conversa");
    expect(html).not.toContain("O orientador está ajustando");
  });

  it("com um item já feito, conta o que falta e oferece continuar", () => {
    const html = render({ session, needsInterview: false, andamento });
    expect(html).toContain("Faltam 15 minutos");
    expect(html).toContain("Continuar");
    expect(html).not.toContain("Começar");
  });

  it("\"Por que essa ordem?\" usa a classe de link (cor de link e sublinhado), não a de texto cinza (card 241)", () => {
    const html = render({ session, needsInterview: false, andamento });
    expect(html).toMatch(/<a href="#\/orientador\?ask=ordem" class="[^"]*whyLink[^"]*">Por que essa ordem\?<\/a>/);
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
    expect(html).toContain("Criar meu primeiro estudo");
    expect(html).not.toContain("Filas e idempotência");
  });

  it("sem aulas, diz para falar com o orientador", () => {
    const html = render({ session: { ...session, items: [] }, needsInterview: false, andamento });
    expect(html).toContain("Nenhuma aula escrita ainda.");
    expect(html).toContain("Criar meu primeiro estudo");
  });

  describe("dia só com revisão", () => {
    const review = {
      id: "review-sd-01-replicacao",
      kind: "review" as const,
      title: "Revisão: Replicação com líder",
      minutes: 3,
      status: "pending" as const,
      lessonRef: { courseId: "sd", lessonId: "01-replicacao" },
      cards: [
        { id: "c1", kind: "selecao" as const, prompt: "Quem aceita escritas?", options: ["Líder", "Seguidor"], status: "pending" as const },
        { id: "c2", kind: "texto" as const, prompt: "Por que replicar?", status: "pending" as const },
      ],
    };
    const reviewDay = { ...session, rationale: "Sessão montada pelo app: revisão do dia.", items: [review] };

    it("diz que não há aula nova, quanto a revisão pede e leva direto à revisão", () => {
      const html = render({ session: reviewDay, needsInterview: false, andamento });
      expect(html).toContain("Hoje é dia de revisão");
      expect(html).toContain("Nenhuma aula nova hoje. Revise 2 cartões em 3 minutos para firmar o que já estudou.");
      expect(html).toContain("Começar a revisão");
      expect(html).toContain('<span>Revisão:</span> <span lang="pt-BR">Replicação com líder</span>');
      expect(html).not.toContain(sessionTitle(3, "pt"));
    });

    it("com lembrete e revisão, mas sem aula, continua sendo dia de revisão", () => {
      const html = render({ session: { ...reviewDay, items: [{ ...session.items[0]!, status: "pending" as const }, review] }, needsInterview: false, andamento });
      expect(html).toContain("Hoje é dia de revisão");
      expect(html).toContain("Começar");
    });

    it("com aula no dia, mantém o título pelos minutos e o Começar de sempre", () => {
      const html = render({ session: { ...session, items: [review, session.items[1]!] }, needsInterview: false, andamento });
      expect(html).toContain(sessionTitle(18, "pt"));
      expect(html).not.toContain("Hoje é dia de revisão");
      expect(html).not.toContain("Começar a revisão");
    });

    it("com itens feitos e pendentes, o resumo soma só o que falta", () => {
      const other = { ...review, id: "review-sd-02-filas", title: "Revisão: Filas", minutes: 4, lessonRef: { courseId: "sd", lessonId: "02-filas" } };
      const items = [{ ...session.items[0]!, status: "done" as const }, { ...review, status: "done" as const }, other];
      const html = render({ session: { ...reviewDay, items }, needsInterview: false, andamento });
      expect(html).toContain("Nenhuma aula nova hoje. Revise 2 cartões em 4 minutos para firmar o que já estudou.");
      expect(html).not.toContain("em 12 minutos");
    });

    it("conta só os cartões ainda não respondidos da revisão pendente", () => {
      const partial = { ...review, cards: [{ ...review.cards[0]!, status: "answered" as const }, review.cards[1]!] };
      const html = render({ session: { ...reviewDay, items: [partial] }, needsInterview: false, andamento });
      expect(html).toContain("Revise 1 cartão em 3 minutos");
    });

    it("com a revisão feita, não oferece o Começar", () => {
      const html = render({ session: { ...reviewDay, items: [{ ...review, status: "done" as const }] }, needsInterview: false, andamento });
      expect(html).toContain("Hoje é dia de revisão");
      expect(html).not.toContain("Começar");
      expect(html).not.toContain("Nenhuma aula nova hoje.");
    });
  });
  describe("próxima revisão", () => {
    const nextReview = { date: "2099-01-15", cards: 3 };
    const allDone = { ...session, items: session.items.map((item) => ({ ...item, status: "done" as const })) };

    it("com a sessão toda feita, diz quando é a próxima revisão", () => {
      const html = render({ session: allDone, needsInterview: false, andamento, nextReview });
      expect(html).toContain("Próxima revisão: ");
      expect(html).toContain("com 3 cartões.");
    });

    it("com item pendente, não mostra a próxima revisão", () => {
      const html = render({ session, needsInterview: false, andamento, nextReview });
      expect(html).not.toContain("Próxima revisão");
    });

    it("sem perfil, mostra a próxima revisão e mantém o convite para o orientador", () => {
      const html = render({ session: null, needsInterview: true, andamento, nextReview });
      expect(html).toContain("Próxima revisão: ");
      expect(html).toContain("O orientador ainda não te conhece.");
      expect(html).toContain("Criar meu primeiro estudo");
    });

    it("sem cartões, não fala de revisão", () => {
      const html = render({ session: allDone, needsInterview: false, andamento, nextReview: null });
      expect(html).not.toContain("Próxima revisão");
    });
  });
});
