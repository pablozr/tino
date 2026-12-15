import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { TodayScreen } from "./TodayScreen.tsx";

const today: TodayResponse = {
  session: null,
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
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
    expect(html).toContain("Não foi possível abrir o Hoje.");
    expect(html).not.toContain("Abrindo o dia…");
  });

  it("com a sessão em mãos, mostra o conteúdo sem aviso de carregamento", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.today, today);
    const html = render(client);
    expect(html).toContain("Criar meu primeiro estudo");
    expect(html).toContain("Últimos 14 dias");
    expect(html).not.toContain("Abrindo o dia…");
  });

  it("em inglês, traduz o topo, o vazio, o andamento e o carregamento", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.today, today);
    const html = render(client, "en");
    expect(html).toContain("Today");
    expect(html).toContain("Create my first course");
    expect(html).toContain("Last 14 days");
    expect(html).toContain("Plan a session");
    expect(html).toContain("No sessions recorded in the last 14 days.");
    expect(html).not.toContain("Últimos 14 dias");
    expect(render(new QueryClient(), "en")).toContain("Opening today…");
  });
});
