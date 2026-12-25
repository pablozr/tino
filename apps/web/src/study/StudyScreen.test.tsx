import type { OverviewCourse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { StudyScreen } from "./StudyScreen.tsx";

// O useChat lê os turnos com useSyncExternalStore sem snapshot de servidor, que o HTML estático exige.
vi.mock("../tutor/useChat.ts", () => ({
  useChat: () => ({ turn: undefined, send: vi.fn(), retry: vi.fn(), stop: vi.fn() }),
}));

const course: OverviewCourse = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "Entender.",
  lessons: [{ id: "02-filas", title: "Filas", summary: "s", minutes: 10, hasCheck: false, written: true }],
  planned: [],
  total: 1,
  done: 0,
  completed: [],
  next: { id: "02-filas", title: "Filas" },
  archived: false,
  lastActivityAt: null,
};

describe("StudyScreen", () => {
  it("mostra o contexto na barra de título, como na Conversa, e não no campo de mensagem", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.overview, { courses: [course] });
    client.setQueryData([...queryKeys.conversation, "sd"], { entries: [] });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <StudyScreen courseId="sd" lesson="02-filas" />
      </QueryClientProvider>,
    );
    const header = html.slice(0, html.indexOf("</header>"));
    expect(header).toContain("Sistemas distribuídos");
    expect(header).toContain("Com base em");
    expect(header).toContain("Filas");
    expect(html.split("Com base em")).toHaveLength(2);
  });

  it("em inglês, traduz a abertura, o campo de mensagem, o estudo não encontrado e o carregamento", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.overview, { courses: [course] });
    client.setQueryData([...queryKeys.conversation, "sd"], { entries: [] });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <LanguageContext.Provider value="en">
          <StudyScreen courseId="sd" lesson="02-filas" />
        </LanguageContext.Provider>
      </QueryClientProvider>,
    );
    expect(html).toContain("This is the course conversation. There are no messages here yet.");
    expect(html).toContain("Ask about the lessons or request the next one");
    expect(html).toContain("Lessons");
    expect(html).not.toContain("Esta é a conversa do estudo");
    const missing = new QueryClient();
    missing.setQueryData(queryKeys.overview, { courses: [course] });
    const notFound = renderToStaticMarkup(
      <QueryClientProvider client={missing}>
        <LanguageContext.Provider value="en">
          <StudyScreen courseId="outro" lesson={undefined} />
        </LanguageContext.Provider>
      </QueryClientProvider>,
    );
    expect(notFound).toContain("Course not found. This link does not match any course in the courses folder.");
    expect(notFound).toContain("Back to Today");
    const loading = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <LanguageContext.Provider value="en">
          <StudyScreen courseId="sd" lesson={undefined} />
        </LanguageContext.Provider>
      </QueryClientProvider>,
    );
    expect(loading).toContain("Opening the course…");
  });
});
