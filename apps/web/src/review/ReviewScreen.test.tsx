import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { ReviewScreen } from "./ReviewScreen.tsx";

const andamento = { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null };

const withReview: TodayResponse = {
  needsInterview: false,
  andamento,
  session: {
    version: 1,
    date: "2026-12-10",
    source: "fallback",
    rationale: "",
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: [
      {
        id: "r1",
        kind: "review",
        status: "pending",
        lessonRef: { courseId: "sd", lessonId: "02-consistencia" },
        title: "Revisão de Consistência",
        minutes: 5,
        cards: [{ id: "a", kind: "texto", prompt: "O que é leitura monotônica?", status: "pending" }],
      },
    ],
  },
};

const render = (client: QueryClient, language: "pt" | "en" = "pt") =>
  renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <ReviewScreen courseId="sd" lessonId="02-consistencia" />
      </QueryClientProvider>
    </LanguageContext>,
  );

describe("ReviewScreen", () => {
  it("enquanto a sessão carrega, mostra a barra e diz que está abrindo", () => {
    const html = render(new QueryClient());
    expect(html).toContain("Abrindo a revisão…");
    expect(html).toContain('href="#/hoje"');
  });

  it("sem a sessão em mãos, o título da tela continua um h1 que pode receber o foco", () => {
    const html = render(new QueryClient());
    expect(html).toMatch(/<h1 tabindex="-1"[^>]*>Revisão<\/h1>/);
  });

  it("com erro, avisa e oferece a volta ao Hoje", async () => {
    // Sem isso, montar uma consulta com erro e sem dados volta a buscar e o HTML estático mostra "Abrindo".
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    await client.prefetchQuery({ queryKey: queryKeys.today, queryFn: () => Promise.reject(new Error("rede")), retry: false });
    const html = render(client);
    expect(html).toContain("Não foi possível abrir a revisão.");
    expect(html).toContain("Voltar ao Hoje");
    expect(html).not.toContain("Abrindo a revisão…");
  });

  it("fora da sessão de hoje, mantém a barra e explica", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.today, { ...withReview, session: { ...withReview.session!, items: [] } });
    const html = render(client);
    expect(html).toContain("Esta revisão não está na sessão de hoje.");
    expect(html).toContain("Revisão");
  });

  it("com a revisão na sessão, mostra o cartão", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.today, withReview);
    const html = render(client);
    expect(html).toContain("Revisão de Consistência");
    expect(html).toContain("O que é leitura monotônica?");
    expect(html).not.toContain("Abrindo a revisão…");
  });

  it("em inglês mostra a barra, a contagem e o cartão em inglês", () => {
    const loading = render(new QueryClient(), "en");
    expect(loading).toContain("Opening the review…");
    expect(loading).toMatch(/<h1 tabindex="-1"[^>]*>Review<\/h1>/);
    expect(loading).not.toContain("Abrindo a revisão…");

    const client = new QueryClient();
    client.setQueryData(queryKeys.today, withReview);
    const html = render(client, "en");
    expect(html).toContain("Card 1 of 1");
    expect(html).toContain("Exit");
    expect(html).toContain("Written · graded at the end");
    expect(html).toContain('placeholder="Write in your own words"');
    expect(html).toContain("Today");
    expect(html).not.toContain("Sair");
  });
});
