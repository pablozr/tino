// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { keepDraft, readDraft, resetDrafts } from "./draftStore.ts";
import { TutorScreen } from "./TutorScreen.tsx";

vi.mock("../flags.ts", () => ({ flags: { enginePicker: false } }));

afterEach(() => {
  resetDrafts();
  vi.unstubAllGlobals();
});

it.each([
  { name: "vira rascunho", kept: "", expected: "Sobre filas" },
  { name: "entra depois do que já estava escrito", kept: "minha dúvida longa", expected: "minha dúvida longa\n\nSobre filas" },
])("o texto que veio no endereço sai do endereço e $name", async ({ kept, expected }) => {
  keepDraft("conversa", kept);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  history.replaceState(null, "", "#/orientador?draft=Sobre%20filas");
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(queryKeys.conversation, { entries: [] });
  const host = document.body.appendChild(document.createElement("main"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <TutorScreen ask={undefined} draft="Sobre filas" saved={undefined} />
        </QueryClientProvider>,
      ),
    );
    expect(location.hash).toBe("#/orientador");
    expect(readDraft("conversa")).toBe(expected);
    expect(host.querySelector("textarea")?.value).toBe(expected);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
