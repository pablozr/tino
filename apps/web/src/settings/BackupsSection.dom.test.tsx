// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { BackupsSection } from "./BackupsSection.tsx";
import { settingsMessages } from "./messages.ts";

let client: QueryClient;
let host: HTMLElement;
let unmount = () => {};
let posts: string[] = [];
let fail = false;
let error: string | null = null;
let twin = false;

const button = (name: string) => [...host.querySelectorAll("button")].find((item) => item.textContent === name);
const click = (name: string) => act(async () => button(name)?.click());

beforeEach(() => {
  posts = [];
  fail = false;
  error = null;
  twin = false;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      posts.push(url);
      return fail
        ? Response.json({ error: { code: "internal", message: "Não deu para restaurar tudo." } }, { status: 500 })
        : new Response(null, { status: 204 });
    }
    return Response.json({
      backups: [
        // Mesma hora na tela, feita segundos depois: já é a mistura.
        ...(twin ? [{ id: "antes-de-restaurar-2027-01-02-093030-000", kind: "pre_restore", date: "2027-01-02", time: "09:30", files: 3 }] : []),
        { id: "antes-de-restaurar-2027-01-02-093000-000", kind: "pre_restore", date: "2027-01-02", time: "09:30", files: 3 },
        { id: "2027-01-01", kind: "daily", date: "2027-01-01", time: null, files: 1 },
      ],
      error,
      pendingBefore: twin ? "antes-de-restaurar-2027-01-02-093000-000" : null,
    });
  }));
});

async function render() {
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  unmount = () => {
    act(() => root.unmount());
    host.remove();
    client.clear();
  };
  await act(async () => root.render(<QueryClientProvider client={client}><BackupsSection /></QueryClientProvider>));
  await vi.waitFor(() => expect(host.querySelectorAll("li")).toHaveLength(twin ? 3 : 2));
}

afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
});

it("lista as cópias, avisa o limite e só restaura depois de confirmar", async () => {
  await render();
  expect(host.textContent).toContain("não protegem contra perda do disco");
  expect([...host.querySelectorAll("li")].map((item) => item.querySelector("p")?.textContent)).toEqual([
    "02/01/2027, 09:30Antes de restaurar",
    "01/01/2027",
  ]);

  await click("Restaurar");
  expect(document.activeElement).toBe(button("Cancelar"));
  expect(host.textContent).toContain("Os arquivos criados depois desta cópia não são apagados");
  await click("Cancelar");
  expect(posts).toEqual([]);
  expect(document.activeElement).toBe(button("Restaurar"));

  client.setQueryData(queryKeys.today, {});
  await click("Restaurar");
  await click("Sim, restaurar");
  await vi.waitFor(() => expect(host.querySelector('[role="status"]')?.textContent).toBe("Cópia restaurada."));
  expect(posts).toHaveLength(1);
  expect(posts[0]).toContain("/api/backups/antes-de-restaurar-2027-01-02-093000-000/restore");
  expect(client.getQueryState(queryKeys.today)?.isInvalidated).toBe(true);
});

it("em inglês, a confirmação também diz que os arquivos criados depois ficam", () => {
  expect(settingsMessages.en.backups.confirm).toContain("Files created after this copy are not deleted");
});

it("com duas cópias da mesma hora, marca só a que tem o estado de antes", async () => {
  twin = true;
  await render();
  expect([...host.querySelectorAll("li")].map((item) => item.querySelector("p")?.textContent)).toEqual([
    "02/01/2027, 09:30Antes de restaurar",
    "02/01/2027, 09:30Antes da restauração que parou",
    "01/01/2027",
  ]);
  expect([...host.querySelectorAll("li button")].map((item) => item.getAttribute("aria-label"))).toEqual([
    "Restaurar a cópia de 02/01/2027, 09:30",
    "Restaurar a cópia de 02/01/2027, 09:30 (Antes da restauração que parou)",
    "Restaurar a cópia de 01/01/2027",
  ]);
});

it("mostra a falha da cópia diária e a da restauração em uma frase", async () => {
  fail = true;
  error = "disk_full";
  await render();
  expect(host.textContent).toContain("A cópia de hoje não foi feita: o disco está cheio.");
  await click("Restaurar");
  await click("Sim, restaurar");
  await vi.waitFor(() => expect([...host.querySelectorAll('[role="alert"]')].map((item) => item.textContent)).toContain("Não deu para restaurar tudo."));
});
