import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "../layout/Sidebar.tsx";
import { resetCodexLogin, setCodexLogin } from "./codexLogin.ts";
import { focusCard, focusTarget, ProvidersSection } from "./ProvidersSection.tsx";
import { SettingsScreen } from "./SettingsScreen.tsx";
import { startCodexCheck } from "./providers.ts";

// A lateral lê a rota pelo hash; aqui a tela aberta é a de Configurações.
vi.mock("../app/useRoute.ts", () => ({ useRoute: () => ({ screen: "settings" }) }));

afterEach(() => resetCodexLogin());

/** Renderiza a seção com o login simulado do Codex no estado pedido (o estado é compartilhado com o chat). */
function withCodex(state: "desconectado" | "conectando" | "conectado") {
  setCodexLogin(state);
  return renderToStaticMarkup(<ProvidersSection picker />);
}

// Corta o HTML no começo de cada cartão (o li com aria-labelledby) e devolve o do provedor pedido.
const card = (html: string, name: string) =>
  html.split(/(?=<li class="[^"]*" aria-labelledby=)/).find((part) => part.includes(`>${name}</h3>`)) ?? "";

describe("Configurações > Provedores (card 215)", () => {
  it("a tela tem o título Configurações e a seção Provedores com um cartão por provedor", () => {
    const html = renderToStaticMarkup(<SettingsScreen />);
    expect(html).toContain(">Configurações</h1>");
    expect(html).toMatch(/<section class="[^"]*" aria-labelledby="([^"]+)"><h2 id="\1" class="[^"]*">Provedores<\/h2>/);
    expect(html.match(/<li class="[^"]*" aria-labelledby=/g)).toHaveLength(2);
    expect(html).toContain("Conectar é só fazer login na sua conta: o tino não pede nem guarda senha.");
  });

  it("cada cartão tem o nome como rótulo e o selo de estado como descrição", () => {
    const html = renderToStaticMarkup(<ProvidersSection picker={false} />);
    const claude = card(html, "Claude");
    const [, name, status] = claude.match(/aria-labelledby="([^"]+)" aria-describedby="([^"]+)"/) ?? [];
    expect(claude).toContain(`<h3 id="${name}" tabindex="-1"`);
    expect(claude).toMatch(new RegExp(`<span id="${status}" class="[^"]*" data-tone="ok"><svg[^>]*aria-hidden="true"[^>]*>.*</svg>Conectado, pela sua assinatura</span>`));
  });

  it("flag desligada: Codex em breve, sem passo a passo nem botão", () => {
    const html = renderToStaticMarkup(<ProvidersSection picker={false} />);
    expect(card(html, "Codex")).toContain('data-tone="off"');
    expect(card(html, "Codex")).toContain("Em breve</span>");
    expect(html).not.toContain("Conferir login");
    expect(html).not.toContain("<button");
  });

  it("flag desligada: cartões sem marca, como antes (card 231)", () => {
    const html = renderToStaticMarkup(<ProvidersSection picker={false} />);
    expect(html).not.toContain("data-logo");
    expect(card(html, "Claude")).toMatch(/<h3 [^>]*>Claude<\/h3>/);
  });

  it("flag ligada: a marca oficial antes do nome, decorativa e local (card 231)", () => {
    const html = renderToStaticMarkup(<ProvidersSection picker />);
    for (const [name, logo] of [
      ["Claude", "claude"],
      ["Codex", "codex"],
    ] as const) {
      const head = card(html, name).match(/<h3 [^>]*>(.*?)<\/h3>/)?.[1] ?? "";
      expect(head).toMatch(new RegExp(`^<svg [^>]*data-logo="${logo}"[^>]*>.*</svg>${name}$`));
      expect(head).toContain('aria-hidden="true"');
      expect(head).toContain('focusable="false"');
      expect(head).not.toMatch(/href=|src=|http/);
    }
  });

  it("flag ligada, desconectado: passo a passo como descrição do botão Conferir login", () => {
    const html = withCodex("desconectado");
    const codex = card(html, "Codex");
    expect(codex).toContain("Não conectado</span>");
    expect(codex).toMatch(/<ol id="[^"]+" class="[^"]*"><li>Instale o Codex CLI no computador.<\/li><li>Faça login no Codex com a sua conta do ChatGPT.<\/li><li>Volte aqui e confira o login.<\/li><\/ol>/);
    const steps = codex.match(/<ol id="([^"]+)"/)?.[1];
    expect(codex).toMatch(new RegExp(`<button type="button" class="[^"]*" data-provider-login="" aria-describedby="${steps}">Conferir login</button>`));
    expect(codex).toContain("Estado simulado: nada é salvo nem enviado.");
  });

  it("flag ligada, conferindo: botão segue focável com aria-disabled e o leitor de tela ouve o estado", () => {
    const codex = card(withCodex("conectando"), "Codex");
    expect(codex).toContain('data-tone="wait"');
    expect(codex).toMatch(/<button type="button" class="[^"]*" data-provider-login="" aria-describedby="[^"]+" aria-disabled="true">Conferindo…<\/button>/);
    expect(codex).toContain('<p role="status" class="sr-only">Conferindo o login do Codex…</p>');
  });

  it("flag ligada, conectado: selo verde, sem passos nem botão", () => {
    const codex = card(withCodex("conectado"), "Codex");
    expect(codex).toContain('data-tone="ok"');
    expect(codex).toContain("Conectado, pela sua assinatura do ChatGPT</span>");
    expect(codex).not.toContain("<ol");
    expect(codex).not.toContain("<button");
    expect(codex).toContain('<p role="status" class="sr-only">Codex conectado.</p>');
  });

  it("nunca pede senha nem guarda credencial: nenhum campo de texto", () => {
    for (const state of ["desconectado", "conectando", "conectado"] as const) {
      expect(withCodex(state)).not.toMatch(/<input|<textarea|password/i);
    }
  });

  it("a conferência só sai de desconectado", () => {
    expect(startCodexCheck("desconectado")).toBe("conectando");
    expect(startCodexCheck("conectando")).toBe("conectando");
    expect(startCodexCheck("conectado")).toBe("conectado");
  });
});

describe("foco no cartão vindo do aviso (card 235)", () => {
  it("o foco vai para o cartão do provedor pedido; sem a flag, o Codex não recebe foco", () => {
    expect(focusTarget("codex", true)).toBe("codex");
    expect(focusTarget("claude", true)).toBe("claude");
    expect(focusTarget("codex", false)).toBeNull();
    expect(focusTarget(undefined, true)).toBeNull();
  });

  it("focusCard foca só o título do cartão alvo", () => {
    const focused: string[] = [];
    const headings = { claude: { focus: () => focused.push("claude") }, codex: { focus: () => focused.push("codex") } };
    focusCard("codex", headings);
    focusCard(null, headings);
    expect(focused).toEqual(["codex"]);
    expect(() => focusCard("claude", { claude: null, codex: null })).not.toThrow();
  });

  it("os dois títulos de cartão podem receber foco", () => {
    const html = withCodex("desconectado");
    expect(card(html, "Claude")).toMatch(/<h3 id="[^"]+" tabindex="-1"/);
    expect(card(html, "Codex")).toMatch(/<h3 id="[^"]+" tabindex="-1"/);
  });
});

describe("lateral (card 215)", () => {
  const html = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Sidebar connected />
    </QueryClientProvider>,
  );

  it("tem o link Configurações, marcado como página atual, e não tem mais o bloco Motores", () => {
    expect(html).toMatch(/<a href="#\/configuracoes" aria-current="page" class="[^"]*"><svg[^>]*>.*?<\/svg>Configurações<\/a>/);
    expect(html).not.toContain("Motores");
    expect(html).not.toContain('type="radio"');
  });
});
