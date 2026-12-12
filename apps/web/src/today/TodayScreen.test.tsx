import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { TodayScreen } from "./TodayScreen.tsx";

const today: TodayResponse = {
  session: null,
  needsInterview: false,
  andamento: { plan: null, course: null, last14: [], sessions14: 0, streakNote: null, trail: null },
};

const render = (client: QueryClient) =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <TodayScreen />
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
    expect(html).toContain("Não foi possível carregar a sessão de hoje.");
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
});
