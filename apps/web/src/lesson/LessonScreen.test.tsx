import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { LessonScreen } from "./LessonScreen.tsx";

const render = (client: QueryClient, language: "pt" | "en" = "pt") =>
  renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <LessonScreen courseId="sd" lessonId="99-nao-existe" fromToday={false} />
      </QueryClientProvider>
    </LanguageContext>,
  );

async function clientWithError(error: Error) {
  // Sem isso, montar uma consulta com erro e sem dados volta a buscar e o HTML estático mostra "Abrindo".
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  await client.prefetchQuery({ queryKey: [...queryKeys.lesson, "sd", "99-nao-existe"], queryFn: () => Promise.reject(error), retry: false });
  return client;
}

describe("LessonScreen sem dados", () => {
  it("enquanto carrega, diz que está abrindo e não oferece ações", () => {
    const html = render(new QueryClient());
    expect(html).toContain("Abrindo a aula…");
    expect(html).not.toContain("Tentar de novo");
  });

  it("com erro, oferece tentar de novo e voltar ao Hoje", async () => {
    const html = render(await clientWithError(new Error("rede")));
    expect(html).toContain("Não foi possível abrir esta aula.");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain("Voltar ao Hoje");
    expect(html).not.toContain("Abrindo a aula…");
  });

  it("aula que não existe avisa em português e só oferece voltar ao Hoje", async () => {
    const html = render(await clientWithError(new ApiError(404, "not_found", "Aula não encontrada")));
    expect(html).toContain("Aula não encontrada. Este link não corresponde a nenhuma aula escrita deste estudo.");
    expect(html).toContain("Voltar ao Hoje");
    expect(html).not.toContain("Não foi possível abrir esta aula.");
    expect(html).not.toContain("Tentar de novo");
  });

  it("aula que não existe avisa em inglês e só oferece voltar ao Today", async () => {
    const html = render(await clientWithError(new ApiError(404, "not_found", "Lesson not found")), "en");
    expect(html).toContain("Lesson not found. This link does not match any written lesson in this course.");
    expect(html).toContain("Back to Today");
    expect(html).not.toContain("Tentar de novo");
    expect(html).not.toContain("Try again");
  });

  it("erro interno do servidor continua oferecendo tentar de novo", async () => {
    const html = render(await clientWithError(new ApiError(500, "internal", "erro interno")));
    expect(html).toContain("Não foi possível abrir esta aula.");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain("Voltar ao Hoje");
  });
});
