import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { OverviewResponse, TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { TodayScreen } from "./TodayScreen.tsx";

const today: TodayResponse = {
  session: null,
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
  nextStep: { now: { kind: "choose_direction", minutes: null, reason: { code: "no_focus" } }, then: null },
};
const overview: OverviewResponse = {
  profileExists: false,
  courses: [],
  todayRemaining: 0,
  boardPending: 0,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};

const render = (client: QueryClient, language: "pt" | "en" = "pt") =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <LanguageContext.Provider value={language}>
        <TodayScreen />
      </LanguageContext.Provider>
    </QueryClientProvider>,
  );

describe("TodayScreen", () => {
  it("enquanto a sessão carrega, diz que está abrindo", () => {
    const html = render(new QueryClient());
    expect(html).toContain("Abrindo o dia…");
    expect(html).not.toContain("Não foi possível");
  });

  it("com erro, avisa e para de dizer que está abrindo", async () => {
    // Sem isso, montar uma consulta com erro e sem dados volta a buscar e o HTML estático mostra "Abrindo".
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    await client.prefetchQuery({ queryKey: queryKeys.today, queryFn: () => Promise.reject(new Error("rede")), retry: false });
    const html = render(client);
    expect(html).toContain("Não foi possível abrir o que fazer agora.");
    expect(html).not.toContain("Abrindo o dia…");
  });

  it("com a sessão em mãos, mostra o conteúdo sem aviso de carregamento", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.today, today);
    client.setQueryData(queryKeys.overview, overview);
    const html = render(client);
    expect(html).toContain("O que você quer aprender?");
    expect(html).not.toContain("14 dias");
    expect(html).not.toContain("Abrindo o dia…");
  });

  it("em inglês, traduz o topo, o começo e o carregamento", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.today, today);
    client.setQueryData(queryKeys.overview, overview);
    const html = render(client, "en");
    expect(html).toContain(">Now</h1>");
    expect(html).toContain("What do you want to learn?");
    expect(html).not.toContain("aprender");
    expect(render(new QueryClient(), "en")).toContain("Opening today…");
  });
});
