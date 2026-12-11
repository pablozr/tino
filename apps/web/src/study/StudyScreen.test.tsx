import type { OverviewCourse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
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
  it("mostra o Lendo na barra de título, como na Conversa, e não no campo de mensagem", () => {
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
    expect(header).toContain("Lendo");
    expect(header).toContain("Filas");
    expect(html.split("Lendo")).toHaveLength(2);
  });
});
