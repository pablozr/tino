// @vitest-environment happy-dom
// "Achou um erro?" leva à conversa da aula com o começo da mensagem pronto e não envia nada.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { LessonResponse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { keepDraft, readDraft, resetDrafts, studyDraftKey } from "../tutor/draftStore.ts";
import { LessonScreen } from "./LessonScreen.tsx";

const lesson = {
  courseId: "sd",
  courseTitle: "Sistemas distribuídos",
  fileName: "03-filas.md",
  filePath: "C:/cofre-ficticio/estudos/sd/03-filas.md",
  completedAt: null,
  exerciseResult: null,
  lesson: { id: "03-filas", title: "Filas", summary: "s", objective: "o", minutes: 15, explanation: "Texto.", example: "Exemplo.", exercise: { kind: "explicar", prompt: "Explique." } },
} satisfies LessonResponse;

let root: Root;
let host: HTMLElement;
const fetchSpy = vi.fn(() => new Promise<Response>(() => {}));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", fetchSpy);
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  resetDrafts();
  fetchSpy.mockClear();
  vi.unstubAllGlobals();
});

function reportLink(language: "pt" | "en", label: string) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData([...queryKeys.lesson, "sd", "03-filas"], lesson);
  act(() => root.render(<LanguageContext value={language}><QueryClientProvider client={client}><LessonScreen courseId="sd" lessonId="03-filas" fromToday={false} /></QueryClientProvider></LanguageContext>));
  return [...host.querySelectorAll("a")].find((link) => link.textContent === label)!;
}

it.each([
  ["pt", "Achou um erro?", "Escrita por IA. Pode conter erros.", "Achei um erro nesta aula: "],
  ["en", "Found a mistake?", "Written by AI. It may contain mistakes.", "I found a mistake in this lesson: "],
] as const)("em %s, abre a conversa da aula com o texto pronto, sem enviar", (language, label, note, draft) => {
  const link = reportLink(language, label);
  expect(link.closest("p")!.textContent).toContain(note);
  expect(link.getAttribute("href")).toContain("lesson=03-filas");
  act(() => link.click());
  expect(readDraft(studyDraftKey("sd"))).toBe(draft);
  expect(fetchSpy.mock.calls.filter(([, init]: unknown[]) => (init as RequestInit | undefined)?.method === "POST")).toEqual([]);
});

it("não apaga o que já estava escrito e não repete o texto", () => {
  keepDraft(studyDraftKey("sd"), "minha dúvida");
  const link = reportLink("pt", "Achou um erro?");
  act(() => link.click());
  act(() => link.click());
  expect(readDraft(studyDraftKey("sd"))).toBe("minha dúvida\n\nAchei um erro nesta aula: ");
});
