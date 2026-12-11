import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LessonScreen } from "./LessonScreen.tsx";

const render = (client: QueryClient) =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <LessonScreen courseId="sd" lessonId="99-nao-existe" fromToday={false} />
    </QueryClientProvider>,
  );

describe("LessonScreen sem dados", () => {
  it("enquanto carrega, diz que está abrindo e não oferece ações", () => {
    const html = render(new QueryClient());
    expect(html).toContain("Abrindo a aula…");
    expect(html).not.toContain("Tentar de novo");
  });

  it("com erro, oferece tentar de novo e voltar ao Hoje", async () => {
    // Sem isso, montar uma consulta com erro e sem dados volta a buscar e o HTML estático mostra "Abrindo".
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    await client.prefetchQuery({ queryKey: [...queryKeys.lesson, "sd", "99-nao-existe"], queryFn: () => Promise.reject(new Error("rede")), retry: false });
    const html = render(client);
    expect(html).toContain("Não foi possível abrir esta aula.");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain("Voltar ao Hoje");
    expect(html).not.toContain("Abrindo a aula…");
  });
});
