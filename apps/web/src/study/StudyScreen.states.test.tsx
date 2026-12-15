import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { OverviewCourse, OverviewResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { StudyScreen } from "./StudyScreen.tsx";

// O useChat lê os turnos com useSyncExternalStore sem snapshot de servidor, que o HTML estático exige.
vi.mock("../tutor/useChat.ts", () => ({
  useChat: () => ({ turn: undefined, send: vi.fn(), retry: vi.fn(), stop: vi.fn() }),
}));

const lesson = (id: string, title: string) => ({ id, title, summary: "s", minutes: 10, hasCheck: false, written: true as const });
const course: OverviewCourse = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "Entender.",
  lessons: [lesson("01-intro", "Introdução"), lesson("02-filas", "Filas")],
  planned: [],
  total: 2,
  done: 1,
  completed: ["01-intro"],
  next: { id: "02-filas", title: "Filas" },
  archived: false,
  lastActivityAt: null,
};

const overview: OverviewResponse = {
  profileExists: true,
  courses: [course],
  todayRemaining: 0,
  boardPending: 0,
  issues: [],
  tutor: { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null },
};

const entries = [{ at: "2026-12-11T10:00:00.000Z", role: "user" as const, text: "Explique a aula 2" }];

function render(courseId: string, options: { lesson?: string; entries?: typeof entries } = {}) {
  const client = new QueryClient();
  client.setQueryData(queryKeys.overview, overview);
  if (options.entries) client.setQueryData([...queryKeys.conversation, courseId], { entries: options.entries });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <StudyScreen courseId={courseId} lesson={options.lesson} />
    </QueryClientProvider>,
  );
}

describe("StudyScreen", () => {
  it("curso que não está na visão geral: estudo não encontrado", () => {
    expect(render("outro")).toContain("Estudo não encontrado.");
  });

  it("enquanto a conversa do estudo carrega, usa o título do curso", () => {
    const html = render("sd");
    expect(html).toContain("Sistemas distribuídos");
    expect(html).toContain("Abrindo o estudo…");
  });

  it("conversa vazia: mostra a abertura do estudo e o andamento ao lado", () => {
    const html = render("sd", { entries: [] });
    expect(html).toContain("Esta é a conversa do estudo.");
    expect(html).toContain("Pergunte sobre as aulas ou peça a próxima");
    expect(html).toContain('href="#/aula/sd/02-filas"');
  });

  it("mostra a conversa do estudo e a aula em foco", () => {
    const html = render("sd", { entries, lesson: "02-filas" });
    expect(html).toContain("Explique a aula 2");
    expect(html).not.toContain("Esta é a conversa do estudo.");
    expect(html).toContain("Filas");
  });
});
