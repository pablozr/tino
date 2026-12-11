import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { BoardScreen } from "./BoardScreen.tsx";

describe("BoardScreen sem dados", () => {
  it("com erro, oferece tentar de novo e voltar ao Hoje", async () => {
    // Sem isso, montar uma consulta com erro e sem dados volta a buscar e o HTML estático mostra "Abrindo".
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    await client.prefetchQuery({ queryKey: queryKeys.board, queryFn: () => Promise.reject(new Error("rede")), retry: false });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <BoardScreen />
      </QueryClientProvider>,
    );
    expect(html).toContain("Não foi possível abrir o quadro.");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain("Voltar ao Hoje");
  });
});
