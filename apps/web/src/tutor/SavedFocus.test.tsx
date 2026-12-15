import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Board } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { SavedFocus } from "./SavedFocus.tsx";

const id = "2026-11-16-ownership-em-rust";
const card = {
  id: `saved:${id}`,
  kind: "saved",
  title: "Ownership em Rust",
  minutes: null,
  lessonRef: null,
  scheduledFor: null,
  completedAt: null,
  result: null,
  saved: { id, kind: "link", url: "https://example.com/a", savedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() },
} as const;

function render(board: Board | undefined, focus: string, language: "pt" | "en" = "pt") {
  const client = new QueryClient();
  if (board) client.setQueryData(queryKeys.board, board);
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <SavedFocus id={focus} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

describe("SavedFocus", () => {
  it("mostra o título e a idade do guardado do quadro", () => {
    const html = render({ pending: 1, lanes: [], inbox: [card] }, id);
    expect(html).toContain("Guardado em foco");
    expect(html).toContain("Ownership em Rust");
    expect(html).toContain("há 3 dias");
  });

  it("não aparece quando o guardado não está no quadro", () => {
    expect(render({ pending: 0, lanes: [], inbox: [] }, id)).toBe("");
    expect(render(undefined, id)).toBe("");
  });

  it("em inglês mostra o rótulo e a idade do guardado em inglês", () => {
    const html = render({ pending: 1, lanes: [], inbox: [card] }, id, "en");
    expect(html).toContain("Saved item in focus");
    expect(html).toContain("Ownership em Rust");
    expect(html).toContain("3 days ago");
    expect(html).not.toContain("Guardado em foco");
    expect(html).not.toContain("há 3 dias");
  });
});
