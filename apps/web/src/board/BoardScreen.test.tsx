import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Board } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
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

const card = { id: "a", kind: "lesson" as const, title: "Outbox", minutes: 12, lessonRef: { courseId: "sd", lessonId: "03b" }, scheduledFor: null, completedAt: null, result: null, saved: null };
const lane: Board["lanes"][number] = { courseId: "sd", title: "Sistemas distribuídos", done: 2, total: 5, idleDays: 4, accuracy: null, columns: { saved: [], todo: [card], week: [], done: [] } };
const savedCard = {
  ...card,
  id: "saved:2026-11-30-hexagonal",
  kind: "saved" as const,
  title: "Hexagonal",
  minutes: null,
  lessonRef: null,
  saved: { id: "2026-11-30-hexagonal", kind: "link" as const, url: "https://example.com/x", savedAt: new Date().toISOString() },
};

function renderBoard(data: Board, language: "pt" | "en" = "pt"): string {
  const client = new QueryClient();
  client.setQueryData(queryKeys.board, data);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <LanguageContext.Provider value={language}>
        <BoardScreen />
      </LanguageContext.Provider>
    </QueryClientProvider>,
  );
}

describe("BoardScreen com dados (card 239)", () => {
  const emptyHint = "Nada guardado. Use Guardar link (G) para guardar um link ou assunto.";

  it("sem nada guardado, explica como guardar", () => {
    expect(renderBoard({ pending: 1, inbox: [], lanes: [lane] })).toContain(emptyHint);
  });

  it("com algo guardado, na caixa de entrada ou numa faixa, a frase sai", () => {
    expect(renderBoard({ pending: 1, inbox: [savedCard], lanes: [lane] })).not.toContain(emptyHint);
    const inLane = { ...lane, columns: { ...lane.columns, saved: [card] } };
    expect(renderBoard({ pending: 1, inbox: [], lanes: [inLane] })).not.toContain(emptyHint);
  });

  it("seletor e Guardar link ficam no mesmo bloco do cabeçalho, para quebrar de linha juntos", () => {
    const html = renderBoard({ pending: 1, inbox: [], lanes: [lane] });
    const block = /<div class="[^"]*controls[^"]*">(.*?)<\/header>/s.exec(html)?.[1] ?? "";
    expect(block).toContain('aria-label="Agrupar"');
    expect(block).toContain("Guardar link");
    expect(html.indexOf("mantido pelo orientador")).toBeLessThan(html.indexOf('aria-label="Agrupar"'));
  });

  it("em inglês, traduz o quadro, as colunas, o seletor, Guardar link e a faixa", () => {
    const html = renderBoard({ pending: 1, inbox: [savedCard], lanes: [{ ...lane, accuracy: 61 }] }, "en");
    expect(html).toContain("Board");
    expect(html).toContain("1 pending · kept by the tutor");
    expect(html).toContain('aria-label="Group"');
    expect(html).toContain("Subject");
    expect(html).toContain("No groups");
    expect(html).toContain("Save link");
    expect(html).toContain("Saved");
    expect(html).toContain("To do");
    expect(html).toContain("This week");
    expect(html).toContain("Done");
    expect(html).toContain("2 of 5 lessons");
    expect(html).toContain("accuracy 61%");
    expect(html).toContain("idle for 4 days");
    expect(html).toContain("No subject");
    expect(html).toContain("1 saved item");
    expect(html).not.toContain("Guardar link");
    expect(renderBoard({ pending: 0, inbox: [], lanes: [lane] }, "en")).toContain("Nothing saved yet. Use Save link (G) to save a link or subject.");
  });
});
