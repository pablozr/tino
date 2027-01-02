// @vitest-environment happy-dom
import type { EnginesResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { Composer } from "./Composer.tsx";
import { keepDraft, resetDrafts } from "./draftStore.ts";

vi.mock("../flags.ts", () => ({ flags: { enginePicker: false } }));

it("mostra o aviso antes de enviar e preserva o texto ao voltar das configurações", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const onSend = vi.fn();
  const composer = (
    <QueryClientProvider client={client}>
      <Composer initialDraft="" draftKey="conversa" running={false} onSend={onSend} onStop={() => {}} />
    </QueryClientProvider>
  );
  function setLogin(loginStatus: "logged_in" | "not_logged_in") {
    client.setQueryData(queryKeys.engines, {
      engines: [{
        id: "claude", name: "Claude", status: "available", loginStatus,
        models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }],
      }],
    } satisfies EnginesResponse);
  }
  const box = () => host.querySelector("textarea")!;
  const send = () => host.querySelector<HTMLButtonElement>('button[aria-label="Enviar"]')!;
  const message = "Quero estudar lógica por 15 minutos por dia.";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    setLogin("not_logged_in");
    await act(async () => root.render(composer));
    const notice = document.getElementById(box().getAttribute("aria-describedby") ?? "");
    expect(notice?.textContent).toBe("O Claude ainda não está conectado. Entre na sua conta para enviar.");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("#/configuracoes?provedor=claude");

    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setValue?.call(box(), message);
      box().dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(send().disabled).toBe(true);
    await act(async () => {
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      box().form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onSend).not.toHaveBeenCalled();
    expect(box().value).toBe(message);

    await act(async () => root.render(null));
    setLogin("logged_in");
    await act(async () => root.render(composer));
    expect(box().value).toBe(message);
    expect(box().hasAttribute("aria-describedby")).toBe(false);
    expect(send().disabled).toBe(false);
    await act(async () => send().click());
    expect(onSend).toHaveBeenCalledExactlyOnceWith(message);
    expect(box().value).toBe("");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    client.clear();
    resetDrafts();
    vi.unstubAllGlobals();
  }
});

it.each([
  { name: "esvazia quando a mensagem reenviada foi aceita", kept: "", expected: "" },
  { name: "mantém o texto que ainda está guardado", kept: "minha dúvida", expected: "minha dúvida" },
])("ao fim do turno, a caixa $name", async ({ kept, expected }) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(queryKeys.engines, { engines: [] } satisfies EnginesResponse);
  const render = (running: boolean) => act(async () => root.render(
    <QueryClientProvider client={client}>
      <Composer initialDraft="" draftKey="conversa" running={running} onSend={async () => null} onStop={() => {}} />
    </QueryClientProvider>,
  ));
  try {
    keepDraft("conversa", "minha dúvida");
    await render(true);
    expect(host.querySelector("textarea")?.value).toBe("minha dúvida");
    keepDraft("conversa", kept);
    await render(false);
    expect(host.querySelector("textarea")?.value).toBe(expected);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    client.clear();
    vi.unstubAllGlobals();
  }
});

it("recusada sem outro turno rodando: o texto volta e o motivo aparece até o próximo envio", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(queryKeys.engines, { engines: [{ id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }] }] } satisfies EnginesResponse);
  const reason = "Este texto é longo demais.";
  const answers = [Promise.resolve<string | null>(reason), Promise.resolve(null)];
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const click = () => act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Enviar"]')!.click());
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <Composer initialDraft="texto colado" draftKey="longo" running={false} onSend={() => answers.shift()} onStop={() => {}} />
      </QueryClientProvider>,
    ));
    await click();
    expect(host.querySelector("textarea")!.value).toBe("texto colado");
    expect(host.querySelector("[role='alert']")?.textContent).toBe(reason);
    await click();
    expect(host.querySelector("[role='alert']")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    client.clear();
    resetDrafts();
    vi.unstubAllGlobals();
  }
});

it("mensagem recusada volta para a caixa, antes do que foi digitado depois", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(queryKeys.engines, { engines: [{ id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }] }] } satisfies EnginesResponse);
  const refusal = Promise.withResolvers<string | null>();
  const composer = (running: boolean) => (
    <QueryClientProvider client={client}>
      <Composer initialDraft="" draftKey="recusa" running={running} onSend={() => refusal.promise} onStop={() => {}} />
    </QueryClientProvider>
  );
  const box = () => host.querySelector("textarea")!;
  const type = (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(box(), text);
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () => root.render(composer(false)));
    await type("segunda mensagem");
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Enviar"]')!.click());
    expect(box().value).toBe("");
    await act(async () => root.render(composer(true)));
    await type("mais uma coisa");
    await act(async () => refusal.resolve("O orientador ainda está respondendo."));
    expect(box().value).toBe("segunda mensagem\n\nmais uma coisa");
    expect(host.querySelector("[role='alert']")?.textContent).toBe("O orientador ainda está respondendo.");
    await act(async () => root.render(composer(false)));
    expect(host.querySelector("[role='alert']")).toBeNull();
    expect(box().value).toBe("segunda mensagem\n\nmais uma coisa");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    client.clear();
    resetDrafts();
    vi.unstubAllGlobals();
  }
});
