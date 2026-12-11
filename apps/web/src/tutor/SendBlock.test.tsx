import type { EnginesResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { Composer } from "./Composer.tsx";
import { choose, resetModelChoice } from "./modelChoice.ts";

const flagState = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("../flags.ts", () => ({ flags: flagState }));

afterEach(() => {
  flagState.enginePicker = true;
  resetModelChoice();
});

const all = ["default", "low", "medium", "high"] as const;
type Login = "logged_in" | "not_logged_in" | "unknown";
/** Catálogo fictício no formato de GET /api/engines, com o login do Codex como o servidor informa (card 223). */
const catalog = (loginStatus: Login = "not_logged_in", codex: "installed" | "not_installed" = "installed"): EnginesResponse["engines"] => [
  { id: "claude", name: "Claude", status: "available", loginStatus: "unknown", models: [{ id: "claude-sonnet-5-5", efforts: [...all] }] },
  { id: "codex", name: "Codex", status: codex, loginStatus, models: [{ id: "gpt-6.2-sol", efforts: [...all] }] },
];

function render({ running = false, engines = catalog() }: { running?: boolean; engines?: EnginesResponse["engines"] | null } = {}) {
  const client = new QueryClient();
  if (engines) client.setQueryData(queryKeys.engines, { engines });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Composer initialDraft="explica filas" running={running} onSend={() => {}} onStop={() => {}} />
    </QueryClientProvider>,
  );
}

const sendButton = (html: string) => html.match(/<button type="submit"[^>]*>/)?.[0] ?? "";

describe("aviso de provedor desconectado (card 216)", () => {
  it("com o Claude, nada de aviso e o envio fica livre", () => {
    const html = render();
    expect(html).not.toContain("não está conectado");
    expect(sendButton(html)).not.toContain("disabled");
  });

  it("Codex escolhido sem login: aviso acima da caixa, atalho para o passo a passo e envio pausado", () => {
    choose({ provider: "codex" });
    const html = render();
    expect(html).toContain("O Codex ainda não está conectado. Conecte para enviar, ou volte para o Claude.");
    expect(html).toContain('href="#/configuracoes?provedor=codex"');
    expect(html).toContain(">Ver como conectar</a>");
    expect(html).toContain(">Usar o Claude</button>");
    // O aviso vem antes da caixa e descreve o campo e o botão de enviar.
    expect(html.indexOf("não está conectado")).toBeLessThan(html.indexOf("<textarea"));
    const [, noticeId] = html.match(/<p id="([^"]+)">O Codex/) ?? [];
    expect(noticeId).toBeTruthy();
    expect(html).toMatch(new RegExp(`<textarea[^>]*aria-describedby="${noticeId}"`));
    expect(sendButton(html)).toContain(`aria-describedby="${noticeId}"`);
    expect(sendButton(html)).toContain('disabled=""');
    // O rascunho fica na caixa.
    expect(html).toContain(">explica filas</textarea>");
    expect(html).toMatch(/role="status" class="sr-only">Envio pausado: o Codex não está conectado\.</);
  });

  it("cada ação do aviso tem a aparência do seu papel: link leva ao cartão do Codex, botão troca para o Claude (card 235)", () => {
    choose({ provider: "codex" });
    const html = render();
    const link = html.match(/<a [^>]*>Ver como conectar<\/a>/)?.[0] ?? "";
    const button = html.match(/<button [^>]*>Usar o Claude<\/button>/)?.[0] ?? "";
    expect(link).toMatch(/class="[^"]*blockedAction[^"]*"/);
    // O botão usa o botão secundário da casa (contorno, e borda no alto contraste), não o estilo de link.
    expect(button).toContain('type="button"');
    expect(button).toMatch(/class="[^"]*outline[^"]*blockedButton[^"]*"/);
    expect(button).not.toContain("blockedAction");
  });

  it("Codex conectado no servidor: sem aviso e envio livre", () => {
    choose({ provider: "codex" });
    const html = render({ engines: catalog("logged_in") });
    expect(html).not.toContain("não está conectado");
    expect(html).not.toContain("confirmar o login");
    expect(sendButton(html)).not.toContain("disabled");
  });

  it("login que não deu para confirmar: aviso neutro, envio livre", () => {
    choose({ provider: "codex" });
    const html = render({ engines: catalog("unknown") });
    expect(html).toContain("Não deu para confirmar o login do Codex. Você pode enviar; se a resposta falhar, confira o login.");
    expect(html).toContain(">Conferir o login</a>");
    expect(html).not.toContain("não está conectado");
    expect(sendButton(html)).not.toContain("disabled");
    expect(sendButton(html)).not.toContain("aria-describedby");
    const [, noticeId] = html.match(/<p id="([^"]+)">Não deu/) ?? [];
    expect(html).toMatch(new RegExp(`<textarea[^>]*aria-describedby="${noticeId}"`));
    expect(html).not.toContain("Envio pausado");
  });

  it("enquanto a lista do servidor não chega, nada de aviso", () => {
    choose({ provider: "codex" });
    const html = render({ engines: null });
    expect(html).not.toContain("não está conectado");
    expect(html).not.toContain("confirmar o login");
  });

  it("respondendo, o botão de parar continua ativo mesmo com o aviso", () => {
    choose({ provider: "codex" });
    const html = render({ running: true });
    expect(html).toContain("não está conectado");
    expect(sendButton(html)).toContain('aria-label="Parar"');
    expect(sendButton(html)).not.toContain("disabled");
  });

  it("Codex não instalado não pode ficar escolhido: a conversa volta ao Claude, sem aviso", () => {
    choose({ provider: "codex" });
    expect(render({ engines: catalog("unknown", "not_installed") })).not.toContain("não está conectado");
  });

  it("flag desligada: nada muda", () => {
    flagState.enginePicker = false;
    choose({ provider: "codex" });
    const html = renderToStaticMarkup(<Composer initialDraft="oi" running={false} onSend={() => {}} onStop={() => {}} />);
    expect(html).not.toContain("não está conectado");
    expect(html).not.toContain("aria-haspopup");
  });
});
