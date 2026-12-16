import type { EnginesResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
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
/** Catálogo fictício no formato de GET /api/engines, com o login como o servidor informa (cards 223 e 227). */
const catalog = (
  loginStatus: Login = "not_logged_in",
  codex: "installed" | "not_installed" = "installed",
  claude: Login = "logged_in",
  pilot = true,
): EnginesResponse["engines"] => [
  { id: "claude", name: "Claude", status: "available", loginStatus: claude, models: [{ id: "claude-sonnet-5-5", efforts: [...all] }] },
  { id: "codex", name: "Codex", status: codex, loginStatus, pilot, models: [{ id: "gpt-6.2-sol", efforts: [...all] }] },
];

function render({ running = false, engines = catalog(), language = "pt" }: { running?: boolean; engines?: EnginesResponse["engines"] | null; language?: "pt" | "en" } = {}) {
  const client = new QueryClient();
  if (engines) client.setQueryData(queryKeys.engines, { engines });
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <Composer initialDraft="explica filas" running={running} onSend={() => {}} onStop={() => {}} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

const sendButton = (html: string) => html.match(/<button type="submit"[^>]*>/)?.[0] ?? "";

describe("aviso de provedor desconectado (card 216)", () => {
  it("sem catálogo não sugere trocar para um provedor ausente", () => {
    const html = render({ engines: [] });
    expect(html).not.toContain("Usar o Codex");
    expect(html).toContain("Conferir o login");
  });

  it("com o Claude, nada de aviso e o envio fica livre", () => {
    const html = render();
    expect(html).not.toContain("não está conectado");
    expect(sendButton(html)).not.toContain("disabled");
  });

  it("Codex escolhido sem login: aviso acima da caixa, atalho para o passo a passo e envio pausado", () => {
    choose({ provider: "codex" });
    const html = render();
    expect(html).toContain("O Codex ainda não está conectado. Entre na sua conta para enviar, ou volte para o Claude.");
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

  it("Codex sem login e Claude também sem login: sem atalho para o Claude", () => {
    choose({ provider: "codex" });
    const html = render({ engines: catalog("not_logged_in", "installed", "not_logged_in") });
    expect(html).toContain("O Codex ainda não está conectado. Entre na sua conta para enviar.");
    expect(html).not.toContain("Usar o");
    expect(sendButton(html)).toContain('disabled=""');
  });

  it("flag desligada: usa Claude e ignora a escolha de Codex", () => {
    flagState.enginePicker = false;
    choose({ provider: "codex" });
    const html = render();
    expect(html).not.toContain("não está conectado");
    expect(html).not.toContain("aria-haspopup");
  });
});

describe("aviso com o login real do Claude (card 230)", () => {
  it("Claude sem login: envio pausado, com atalho para o Codex conectado", () => {
    const html = render({ engines: catalog("logged_in", "installed", "not_logged_in") });
    expect(html).toContain("O Claude ainda não está conectado. Entre na sua conta para enviar, ou use o Codex.");
    expect(html).toContain('href="#/configuracoes?provedor=claude"');
    expect(html).toContain(">Ver como conectar</a>");
    expect(html).toContain(">Usar o Codex</button>");
    expect(sendButton(html)).toContain('disabled=""');
    expect(html).toMatch(/role="status" class="sr-only">Envio pausado: o Claude não está conectado\.</);
    expect(html).toContain(">explica filas</textarea>");
  });

  it("Claude sem login e Codex não instalado: sem atalho, envio pausado", () => {
    const html = render({ engines: catalog("unknown", "not_installed", "not_logged_in") });
    expect(html).toContain("O Claude ainda não está conectado. Entre na sua conta para enviar.");
    expect(html).not.toContain("Usar o");
    expect(sendButton(html)).toContain('disabled=""');
  });

  it("Claude sem login e Codex com login não confirmado: o atalho aparece, porque o Codex pode funcionar", () => {
    const html = render({ engines: catalog("unknown", "installed", "not_logged_in") });
    expect(html).toContain(">Usar o Codex</button>");
  });

  it("login do Claude não confirmado: aviso neutro, envio livre", () => {
    const html = render({ engines: catalog("logged_in", "installed", "unknown") });
    expect(html).toContain("Não deu para confirmar o login do Claude. Você pode enviar; se a resposta falhar, confira o login.");
    expect(html).toContain(">Conferir o login</a>");
    expect(html).toContain(">Usar o Codex</button>");
    expect(sendButton(html)).not.toContain("disabled");
    expect(html).not.toContain("Envio pausado");
  });

  it("Claude conectado: nada de aviso", () => {
    const html = render({ engines: catalog("not_logged_in", "installed", "logged_in") });
    expect(html).not.toContain("não está conectado");
    expect(html).not.toContain("confirmar o login");
  });

  it("flag desligada: avisa quando o Claude está desconectado e pausa o envio", () => {
    flagState.enginePicker = false;
    const client = new QueryClient();
    client.setQueryData(queryKeys.engines, { engines: catalog("logged_in", "installed", "not_logged_in") });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Composer initialDraft="oi" running={false} onSend={() => {}} onStop={() => {}} />
      </QueryClientProvider>,
    );
    expect(html).toContain("O Claude ainda não está conectado. Entre na sua conta para enviar.");
    expect(html).toContain('href="#/configuracoes?provedor=claude"');
    expect(html).not.toContain("Usar o Codex");
    expect(sendButton(html)).toContain('disabled=""');
  });

  it("flag desligada: login não confirmado deixa o envio livre", () => {
    flagState.enginePicker = false;
    for (const engines of [null, catalog("logged_in", "installed", "unknown")]) {
      const html = render({ engines });
      expect(html).not.toContain("não está conectado");
      expect(sendButton(html)).not.toContain('disabled=""');
    }
  });
});

describe("o atalho só oferece um provedor que o seletor aceita (card 373)", () => {
  const steps = {
    pt: { text: "O Claude ainda não está conectado. Entre na sua conta para enviar.", how: ">Ver como conectar</a>", use: "Usar o" },
    en: { text: "Claude isn't connected yet. Sign in to your account to send.", how: ">See how to connect</a>", use: ">Use " },
  };

  for (const language of ["pt", "en"] as const) {
    for (const codex of ["logged_in", "unknown"] as const) {
      it(`Claude sem login e Codex em teste (${codex}, ${language}): sem atalho, com o caminho para entrar no Claude`, () => {
        const html = render({ engines: catalog(codex, "installed", "not_logged_in", false), language }).replaceAll("&#x27;", "'");
        expect(html).not.toContain(steps[language].use);
        expect(html).toContain(steps[language].text);
        expect(html).toContain(steps[language].how);
        expect(html).toContain('href="#/configuracoes?provedor=claude"');
      });
    }
  }

  it("login do Claude não confirmado e Codex em teste: aviso neutro, sem atalho", () => {
    const html = render({ engines: catalog("logged_in", "installed", "unknown", false) });
    expect(html).toContain("Não deu para confirmar o login do Claude.");
    expect(html).not.toContain("Usar o");
  });

  it("Codex liberado: o atalho aparece, e escolher o Codex tira o aviso", () => {
    const engines = catalog("logged_in", "installed", "not_logged_in");
    expect(render({ engines })).toContain(">Usar o Codex</button>");
    choose({ provider: "codex" });
    expect(render({ engines })).not.toContain("não está conectado");
  });

  it("Codex liberado sem login: o atalho volta para o Claude, e escolher o Claude tira o aviso", () => {
    choose({ provider: "codex" });
    expect(render()).toContain(">Usar o Claude</button>");
    choose({ provider: "claude" });
    expect(render()).not.toContain("não está conectado");
  });
});

describe("Claude Code ausente (card 395)", () => {
  const absent = (codexLogin: Login = "logged_in", pilot = true): EnginesResponse["engines"] => [
    { id: "claude", name: "Claude", status: "not_installed", loginStatus: "unknown", models: [{ id: "claude-sonnet-5-5", efforts: [...all] }] },
    { id: "codex", name: "Codex", status: "not_installed", loginStatus: codexLogin, pilot, models: [{ id: "gpt-6.2-sol", efforts: [...all] }] },
  ];

  it("em português diz que o Claude Code não está instalado, como resolver e deixa tentar enviar", () => {
    const html = render({ engines: absent("unknown", false) });
    expect(html).toContain("O Claude Code não está instalado neste computador. Para instalar, execute no PowerShell irm https://claude.ai/install.ps1 | iex, rode claude auth login e tente de novo; você ainda pode enviar.");
    expect(html).toContain('href="#/configuracoes?provedor=claude"');
    expect(html).toContain(">Ver como conectar</a>");
    expect(html).not.toContain("Não deu para confirmar o login");
    expect(html).not.toContain("Envio pausado");
    expect(sendButton(html)).not.toContain("disabled");
    const [, noticeId] = html.match(/<p id="([^"]+)">O Claude Code/) ?? [];
    expect(html).toMatch(new RegExp(`<textarea[^>]*aria-describedby="${noticeId}"`));
  });

  it("em inglês explica o que falta e como conectar", () => {
    const html = render({ engines: absent("unknown", false), language: "en" }).replaceAll("&#x27;", "'");
    expect(html).toContain("Claude Code isn't installed on this computer. To install it, run irm https://claude.ai/install.ps1 | iex in PowerShell, run claude auth login and try again; you can still send.");
    expect(html).toContain(">See how to connect</a>");
    expect(html).toContain('href="#/configuracoes?provedor=claude"');
    expect(html).not.toContain("Couldn't confirm your Claude sign-in");
    expect(sendButton(html)).not.toContain("disabled");
  });

  it("com o seletor desligado também avisa que falta instalar", () => {
    flagState.enginePicker = false;
    const client = new QueryClient();
    client.setQueryData(queryKeys.engines, { engines: absent("unknown", false) });
    const html = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Composer initialDraft="oi" running={false} onSend={() => {}} onStop={() => {}} />
      </QueryClientProvider>,
    );
    expect(html).toContain("O Claude Code não está instalado neste computador.");
    expect(html).toContain('href="#/configuracoes?provedor=claude"');
    expect(html).not.toContain("Não deu para confirmar o login");
    expect(sendButton(html)).not.toContain("disabled");
  });

  it("com o Claude ausente e o Codex conectado e liberado, oferece o atalho para o Codex", () => {
    const engines = absent("logged_in", true).map((engine) => engine.id === "codex" ? { ...engine, status: "installed" as const } : engine);
    const html = render({ engines });
    expect(html).toContain("O Claude Code não está instalado neste computador.");
    expect(html).toContain(">Usar o Codex</button>");
  });
});

describe("aviso de provedor desconectado em inglês", () => {
  it("explica o bloqueio, o caminho para conectar e o atalho em inglês", () => {
    choose({ provider: "codex" });
    const html = render({ language: "en" }).replaceAll("&#x27;", "'");
    expect(html).toContain("Codex isn't connected yet. Sign in to your account to send, or switch back to Claude.");
    expect(html).toContain(">See how to connect</a>");
    expect(html).toContain(">Use Claude</button>");
    expect(html).toContain("Sending paused: Codex isn't connected.");
    expect(html).toContain('aria-label="Send"');
    expect(html).not.toContain("não está conectado");
    expect(html).not.toContain("Ver como conectar");
  });

  it("login não confirmado fica neutro e em inglês", () => {
    choose({ provider: "codex" });
    const html = render({ engines: catalog("unknown"), language: "en" }).replaceAll("&#x27;", "'");
    expect(html).toContain("Couldn't confirm your Codex sign-in. You can send; if the reply fails, check your sign-in.");
    expect(html).toContain(">Check sign-in</a>");
    expect(sendButton(html)).not.toContain('disabled=""');
    expect(html).not.toContain("Envio pausado");
  });
});
