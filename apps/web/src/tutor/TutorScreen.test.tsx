import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { OverviewResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { TutorScreen } from "./TutorScreen.tsx";

// O useChat lê os turnos com useSyncExternalStore sem snapshot de servidor, que o HTML estático exige.
vi.mock("./useChat.ts", () => ({
  useChat: () => ({ turn: undefined, send: vi.fn(), retry: vi.fn(), stop: vi.fn() }),
}));

const overview: OverviewResponse = {
  profileExists: true,
  courses: [],
  todayRemaining: 0,
  boardPending: 0,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};

const entries = [
  { at: "2026-12-11T10:00:00.000Z", role: "user" as const, text: "Quero estudar filas" },
  { at: "2026-12-11T10:00:01.000Z", role: "assistant" as const, text: "Vamos começar pela entrega pelo menos uma vez." },
];

function render(data: { entries: typeof entries } | undefined, profileExists = true, draft?: string) {
  const client = new QueryClient();
  if (data) client.setQueryData(queryKeys.conversation, data);
  client.setQueryData(queryKeys.overview, { ...overview, profileExists });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <TutorScreen ask={undefined} draft={draft} saved={undefined} />
    </QueryClientProvider>,
  );
}

describe("TutorScreen", () => {
  it("enquanto a conversa carrega, diz que está abrindo", () => {
    const html = render(undefined);
    expect(html).toContain("Abrindo a conversa…");
    expect(html).not.toContain("<textarea");
  });

  it("mostra a conversa gravada e o campo de mensagem", () => {
    const html = render({ entries });
    expect(html).toContain("Quero estudar filas");
    expect(html).toContain("Vamos começar pela entrega pelo menos uma vez.");
    expect(html).toContain("<textarea");
    expect(html).not.toContain("Pergunte o que estudar hoje");
  });

  it("conversa vazia: abertura de quem já tem perfil", () => {
    expect(render({ entries: [] })).toContain("Pergunte o que estudar hoje, tire uma dúvida ou cole um link para guardar.");
  });

  it("conversa vazia antes do perfil: pede o que quer estudar e o tempo por dia", () => {
    expect(render({ entries: [] }, false)).toContain("Antes da primeira sessão, me conte o que você quer estudar");
  });

  it("começa com o rascunho vindo da rota", () => {
    expect(render({ entries: [] }, true, "Resumo do artigo")).toContain("Resumo do artigo");
  });
});
