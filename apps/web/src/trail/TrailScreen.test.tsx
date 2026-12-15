import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { TrailScreen } from "./TrailScreen.tsx";

const render = (client: QueryClient, language: "pt" | "en" = "pt") =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <LanguageContext.Provider value={language}>
        <TrailScreen courseId="curso-inexistente" />
      </LanguageContext.Provider>
    </QueryClientProvider>,
  );

describe("TrailScreen sem dados", () => {
  it("enquanto carrega, usa o título Trilha e não mostra o id do curso", () => {
    const html = render(new QueryClient());
    expect(html).toContain("Trilha");
    expect(html).toContain("Abrindo a trilha…");
    expect(html).not.toContain("curso-inexistente");
    expect(html).not.toContain("Voltar ao estudo");
  });

  it("com erro, oferece tentar de novo e voltar ao Hoje, sem o Voltar ao estudo", async () => {
    // Sem isso, montar uma consulta com erro e sem dados volta a buscar e o HTML estático mostra "Abrindo".
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    await client.prefetchQuery({ queryKey: [...queryKeys.trail, "curso-inexistente"], queryFn: () => Promise.reject(new Error("404")), retry: false });
    const html = render(client);
    expect(html).toContain("Não foi possível abrir a trilha.");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain("Voltar ao Hoje");
    expect(html).not.toContain("Voltar ao estudo");
    expect(html).not.toContain("curso-inexistente");
  });

  it("em inglês, traduz o título, o carregamento e o erro", async () => {
    const loading = render(new QueryClient(), "en");
    expect(loading).toContain("Learning path");
    expect(loading).toContain("Opening the learning path…");
    expect(loading).not.toContain("Abrindo a trilha");
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    await client.prefetchQuery({ queryKey: [...queryKeys.trail, "curso-inexistente"], queryFn: () => Promise.reject(new Error("404")), retry: false });
    const error = render(client, "en");
    expect(error).toContain("Couldn&#x27;t open the learning path.");
    expect(error).not.toContain("Não foi possível abrir a trilha.");
  });
});
