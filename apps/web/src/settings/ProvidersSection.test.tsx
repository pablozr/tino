import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { Sidebar } from "../layout/Sidebar.tsx";
import { focusCard, focusTarget, ProvidersSection } from "./ProvidersSection.tsx";
import { SettingsScreen } from "./SettingsScreen.tsx";
import { queryKeys } from "../api/query-keys.ts";
import { loginState } from "./providers.ts";

// A lateral lê a rota pelo hash; aqui a tela aberta é a de Configurações.
vi.mock("../app/useRoute.ts", () => ({ useRoute: () => ({ screen: "settings" }) }));

type Login = "logged_in" | "not_logged_in" | "unknown";
/** Comando fictício do perfil do piloto, no formato que o servidor informa (card 382). */
const pilotLogin = "$env:CODEX_HOME = 'C:\\Estudos\\Tino\\codex-pilot'; codex login";
// O React escapa o apóstrofo no HTML.
const pilotLoginHtml = pilotLogin.replaceAll("'", "&#x27;");
const sol = [{ id: "gpt-6.2-sol", efforts: ["default" as const] }];
/** Catálogo fictício de GET /api/engines com o login como o servidor informa (cards 223 e 227). */
const engines = (
  loginStatus: Login,
  status: "installed" | "not_installed" = "installed",
  claude: Login = "logged_in",
  claudeStatus: "available" | "not_installed" = "available",
) => [
  {
    id: "claude" as const,
    name: "Claude" as const,
    status: claudeStatus,
    loginStatus: claude,
    models: [{ id: "claude-sonnet-5-5", efforts: ["default" as const] }],
  },
  { id: "codex" as const, name: "Codex" as const, status, loginStatus, loginCommand: pilotLogin, models: sol },
];

/** Renderiza a seção com o catálogo pedido; sem catálogo, a consulta ainda está em curso. */
function withCodex(
  login: Login | null,
  status: "installed" | "not_installed" = "installed",
  claude: Login = "logged_in",
  claudeStatus: "available" | "not_installed" = "available",
) {
  return renderProviders(true, login ? engines(login, status, claude, claudeStatus) : undefined);
}

function renderProviders(picker: boolean, list?: ReturnType<typeof engines>) {
  const client = new QueryClient();
  if (list) client.setQueryData(queryKeys.engines, { engines: list });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ProvidersSection picker={picker} />
    </QueryClientProvider>,
  );
}

// Corta o HTML no começo de cada cartão (o li com aria-labelledby) e devolve o do provedor pedido.
const card = (html: string, name: string) =>
  html.split(/(?=<li class="[^"]*" aria-labelledby=)/).find((part) => part.includes(`>${name}</h3>`)) ?? "";

describe("Configurações > Provedores (card 215)", () => {
  it("a tela tem o título Configurações e a seção Provedores com um cartão por provedor", () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <SettingsScreen />
      </QueryClientProvider>,
    );
    expect(html).toContain(">Configurações</h1>");
    expect(html).toMatch(/<section class="[^"]*" aria-labelledby="([^"]+)"><h2 id="\1" class="[^"]*">Provedores<\/h2>/);
    expect(html.match(/<li class="[^"]*" aria-labelledby=/g)).toHaveLength(2);
    expect(html).toContain("Conectar é só fazer login na sua conta: o Tino não pede nem guarda senha.");
  });

  it("cada cartão tem o nome como rótulo e o selo de estado como descrição", () => {
    const html = renderProviders(false, engines("logged_in"));
    const claude = card(html, "Claude");
    const [, name, status] = claude.match(/aria-labelledby="([^"]+)" aria-describedby="([^"]+)"/) ?? [];
    expect(claude).toContain(`<h3 id="${name}" tabindex="-1"`);
    expect(claude).toMatch(new RegExp(`<span id="${status}" class="[^"]*" data-tone="ok"><svg[^>]*aria-hidden="true"[^>]*>.*</svg>Conectado, pela sua assinatura</span>`));
  });

  it("flag desligada: Codex em breve, sem passo a passo nem botão", () => {
    const html = renderProviders(false, engines("not_logged_in", "installed", "not_logged_in"));
    expect(card(html, "Codex")).toContain('data-tone="off"');
    expect(card(html, "Codex")).toContain("Em breve</span>");
    expect(card(html, "Codex")).not.toContain("Conferir login");
    expect(card(html, "Codex")).not.toContain("<button");
  });

  it("flag desligada: cartões sem marca, como antes (card 231)", () => {
    const html = renderProviders(false);
    expect(html).not.toContain("data-logo");
    expect(card(html, "Claude")).toMatch(/<h3 [^>]*>Claude<\/h3>/);
  });

  it("flag ligada: a marca oficial antes do nome, decorativa e local (card 231)", () => {
    const html = withCodex("not_logged_in");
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

  it("flag ligada, não conectado no servidor: passo a passo como descrição do botão Conferir login", () => {
    const codex = card(withCodex("not_logged_in"), "Codex");
    expect(codex).toContain('data-tone="off"');
    expect(codex).toContain("Não conectado</span>");
    expect(codex).toContain(`"><li>Abra o PowerShell.</li><li>Execute <code>${pilotLoginHtml}</code> e entre com a sua conta do ChatGPT.</li><li>Volte aqui e confira o login.</li></ol>`);
    // Com a CLI presente, não manda instalar de novo (card 248).
    expect(codex).not.toContain("Instale");
    const steps = codex.match(/<ol id="([^"]+)"/)?.[1];
    expect(codex).toMatch(new RegExp(`<button type="button" class="[^"]*" data-provider-login="" aria-describedby="${steps}">Conferir login</button>`));
  });

  it("flag ligada, conectado no servidor: selo verde, sem passos nem botão", () => {
    const codex = card(withCodex("logged_in"), "Codex");
    expect(codex).toContain('data-tone="ok"');
    expect(codex).toContain("Conectado, pela sua assinatura do ChatGPT</span>");
    expect(codex).not.toContain("<ol");
    expect(codex).not.toContain("<button");
  });

  it("flag ligada, login não confirmado: selo neutro, explicação e o botão para conferir de novo", () => {
    const codex = card(withCodex("unknown"), "Codex");
    expect(codex).toContain('data-tone="unknown"');
    expect(codex).toContain("Login não confirmado</span>");
    expect(codex).toContain("Não deu para conferir o login agora. Você pode enviar; se a resposta falhar, confira o login.");
    expect(codex).toContain(">Conferir login</button>");
  });

  it("flag ligada, Codex não instalado: selo e passo a passo, sem prometer o envio", () => {
    const codex = card(withCodex("unknown", "not_installed"), "Codex");
    expect(codex).toContain("Não instalado</span>");
    expect(codex).toContain(`"><li>Instale o Codex CLI no computador.</li><li>Abra o PowerShell.</li><li>Execute <code>${pilotLoginHtml}</code> e entre com a sua conta do ChatGPT.</li><li>Volte aqui e confira o login.</li></ol>`);
    expect(codex).not.toContain("Você ainda pode enviar");
  });

  it("flag ligada, enquanto o servidor não responde: só o selo de conferindo", () => {
    const codex = card(withCodex(null), "Codex");
    expect(codex).toContain('data-tone="wait"');
    expect(codex).toContain("Conferindo o login…</span>");
    expect(codex).not.toContain("<button");
  });

  it("nenhum estado simulado sobra: sem aviso de simulação", () => {
    for (const login of ["logged_in", "not_logged_in", "unknown"] as const) {
      expect(withCodex(login)).not.toContain("simulad");
    }
  });

  it("nunca pede senha nem guarda credencial: nenhum campo de texto", () => {
    for (const login of ["logged_in", "not_logged_in", "unknown", null] as const) {
      expect(withCodex(login)).not.toMatch(/<input|<textarea|password/i);
    }
  });

  it("loginState do Codex: instalação primeiro, depois o login que o servidor confirmou", () => {
    expect(loginState(undefined, "codex")).toBe("conferindo");
    expect(loginState(engines("logged_in"), "codex")).toBe("conectado");
    expect(loginState(engines("not_logged_in"), "codex")).toBe("desconectado");
    expect(loginState(engines("unknown"), "codex")).toBe("desconhecido");
    expect(loginState(engines("logged_in", "not_installed"), "codex")).toBe("naoInstalado");
  });
});

it("sem o comando do servidor, o Codex não mostra um login de outro perfil, só o botão de conferir (card 383)", () => {
  const list = engines("not_logged_in").map((engine) => (engine.id === "codex" ? { ...engine, loginCommand: undefined } : engine));
  const codex = card(renderProviders(true, list as ReturnType<typeof engines>), "Codex");
  expect(codex).not.toContain("codex login");
  expect(codex).not.toContain("<ol");
  expect(codex).not.toContain("Copiar o comando");
  expect(codex).not.toContain("aria-describedby=\"undefined");
  expect(codex).toMatch(/<button type="button" class="[^"]*" data-provider-login="">Conferir login<\/button>/);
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
    const html = withCodex("not_logged_in");
    expect(card(html, "Claude")).toMatch(/<h3 id="[^"]+" tabindex="-1"/);
    expect(card(html, "Codex")).toMatch(/<h3 id="[^"]+" tabindex="-1"/);
  });
});

describe.each([true, false])("Configurações > Provedores, login real do Claude (seletor: %s)", (picker) => {
  const withClaude = (login: Login | null) =>
    card(renderProviders(picker, login ? engines("logged_in", "installed", login) : undefined), "Claude");

  it("Claude sem login: selo, passo a passo com o comando e Conferir login", () => {
    const claude = withClaude("not_logged_in");
    expect(claude).toContain('data-tone="off"');
    expect(claude).toContain("Não conectado</span>");
    expect(claude).toMatch(/<ol id="([^"]+)" class="[^"]*"><li>Abra o Terminal.<\/li><li>Execute <code>claude auth login<\/code> e entre com a conta da sua assinatura do Claude.<\/li><li>Volte aqui e confira o login.<\/li><\/ol>/);
    const steps = claude.match(/<ol id="([^"]+)"/)?.[1];
    expect(claude).toMatch(new RegExp(`<button type="button" class="[^"]*" data-provider-login="" aria-describedby="${steps}">Conferir login</button>`));
  });

  it("Claude conectado no servidor: selo verde, sem passos nem botão", () => {
    const claude = withClaude("logged_in");
    expect(claude).toContain('data-tone="ok"');
    expect(claude).toContain("Conectado, pela sua assinatura</span>");
    expect(claude).not.toContain("<ol");
    expect(claude).not.toContain("<button");
  });

  it("login do Claude não confirmado: selo neutro e a explicação de que ainda dá para enviar", () => {
    const claude = withClaude("unknown");
    expect(claude).toContain('data-tone="unknown"');
    expect(claude).toContain("Login não confirmado</span>");
    expect(claude).toContain("Não deu para conferir o login agora. Você pode enviar; se a resposta falhar, confira o login.");
    expect(claude).toContain(">Conferir login</button>");
  });

  it("enquanto o servidor não responde: o Claude só mostra conferindo", () => {
    const claude = withClaude(null);
    expect(claude).toContain('data-tone="wait"');
    expect(claude).toContain("Conferindo o login…</span>");
    expect(claude).not.toContain("<button");
  });

  it("nenhum Claude conectado fixo quando o servidor diz outra coisa", () => {
    for (const login of ["not_logged_in", "unknown", null] as const) {
      expect(withClaude(login)).not.toContain('data-tone="ok"');
    }
  });
});

it("loginState do Claude: o login que o servidor confirmou", () => {
  expect(loginState(undefined, "claude")).toBe("conferindo");
  expect(loginState(engines("unknown", "installed", "logged_in"), "claude")).toBe("conectado");
  expect(loginState(engines("logged_in", "installed", "not_logged_in"), "claude")).toBe("desconectado");
  expect(loginState(engines("logged_in", "installed", "unknown"), "claude")).toBe("desconhecido");
});

describe("lateral (card 215)", () => {
  const html = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Sidebar connected onSearch={() => {}} />
    </QueryClientProvider>,
  );

  it("tem o link Configurações, marcado como página atual, e não tem mais o bloco Motores", () => {
    expect(html).toMatch(/<a href="#\/configuracoes" aria-current="page" class="[^"]*"><svg[^>]*>.*?<\/svg>Configurações<\/a>/);
    expect(html).not.toContain("Motores");
    expect(html).not.toContain('type="radio"');
  });
});

describe("Configurações > Provedores, CLI ausente e passos certos (card 248)", () => {
  it("Claude sem a CLI: selo Não instalado e o passo de instalar antes do comando de login", () => {
    const claude = card(withCodex("logged_in", "installed", "unknown", "not_installed"), "Claude");
    expect(claude).toContain('data-tone="off"');
    expect(claude).toContain("Não instalado</span>");
    expect(claude).toMatch(/<ol id="[^"]+" class="[^"]*"><li>Instale o Claude Code no computador. No PowerShell, execute irm https:\/\/claude\.ai\/install\.ps1 \| iex\.<\/li><li>Abra o Terminal.<\/li><li>Execute <code>claude auth login<\/code> e entre com a conta da sua assinatura do Claude.<\/li><li>Volte aqui e confira o login.<\/li><\/ol>/);
    expect(claude).toContain(">Conferir login</button>");
    expect(claude).not.toContain("Você ainda pode enviar");
  });

  it("Claude sem a CLI em inglês: diz como instalar pelo PowerShell antes de entrar", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.engines, { engines: engines("logged_in", "installed", "unknown", "not_installed") });
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <QueryClientProvider client={client}>
          <ProvidersSection picker />
        </QueryClientProvider>
      </LanguageContext>,
    );
    const claude = card(html, "Claude");
    expect(claude).toContain("Not installed</span>");
    expect(claude).toContain("<li>Install Claude Code on your computer. In PowerShell, run irm https://claude.ai/install.ps1 | iex.</li>");
    expect(claude).toContain("<li>Run <code>claude auth login</code> and sign in with your Claude subscription account.</li>");
  });

  it("Claude com a CLI e sem login: só o comando de login, sem mandar instalar", () => {
    const claude = card(withCodex("logged_in", "installed", "not_logged_in"), "Claude");
    expect(claude).toContain("<code>claude auth login</code>");
    expect(claude).not.toContain("Instale");
  });

  it("cada provedor tem o seu comando de login", () => {
    const html = withCodex("not_logged_in", "installed", "not_logged_in");
    expect(card(html, "Claude")).not.toContain("codex login");
    expect(card(html, "Codex")).not.toContain("claude auth login");
  });

  it("loginState: Claude sem a CLI vira naoInstalado", () => {
    expect(loginState(engines("logged_in", "installed", "unknown", "not_installed"), "claude")).toBe("naoInstalado");
  });
});

it("em inglês, traduz o título, os selos e os passos de login dos dois provedores", () => {
  const client = new QueryClient();
  client.setQueryData(queryKeys.engines, { engines: engines("unknown", "not_installed", "not_logged_in") });
  const html = renderToStaticMarkup(
    <LanguageContext value="en">
      <QueryClientProvider client={client}>
        <ProvidersSection picker />
      </QueryClientProvider>
    </LanguageContext>,
  );
  expect(html).toContain(">Providers</h2>");
  expect(card(html, "Claude")).toContain("Not connected</span>");
  expect(card(html, "Claude")).toContain("<li>Open Terminal.</li><li>Run <code>claude auth login</code> and sign in with your Claude subscription account.</li><li>Come back here and check your sign-in.</li>");
  expect(card(html, "Claude")).toContain(">Check sign-in</button>");
  expect(card(html, "Codex")).toContain("Not installed</span>");
  expect(card(html, "Codex")).toContain("<li>Install the Codex CLI on your computer.</li><li>Open PowerShell.</li>");
  expect(card(html, "Codex")).toContain(`Run <code>${pilotLoginHtml}</code> and sign in with your ChatGPT account.`);
});
