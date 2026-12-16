import type { EnginesResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { ProviderNotice } from "./ProviderNotice.tsx";

function render(status: "available" | "not_installed", loginStatus: "logged_in" | "not_logged_in" | "unknown" | null, language: "pt" | "en" = "pt") {
  const client = new QueryClient();
  if (loginStatus !== null) {
    client.setQueryData(queryKeys.engines, {
      engines: [{ id: "claude", name: "Claude", status, loginStatus, models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }] }],
    } satisfies EnginesResponse);
  }
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
        <ProviderNotice />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

describe("aviso do Claude nas telas (card 395)", () => {
  it("sem a CLI diz que o Claude Code não está instalado e leva ao cartão em Configurações", () => {
    const html = render("not_installed", "unknown");
    expect(html).toContain('role="status"');
    expect(html).toContain("O Claude Code não está instalado neste computador. Para instalar, execute no PowerShell irm https://claude.ai/install.ps1 | iex, rode claude auth login e entre na sua conta para usar o orientador.");
    expect(html).toContain('<a href="#/configuracoes?provedor=claude">Ver como conectar</a>');
  });

  it("instalado sem login diz que o Claude não está conectado e como resolver", () => {
    const html = render("available", "not_logged_in");
    expect(html).toContain("O Claude ainda não está conectado. Entre na sua conta para usar o orientador.");
    expect(html).toContain('<a href="#/configuracoes?provedor=claude">Ver como conectar</a>');
  });

  it("em inglês traz os mesmos dois avisos", () => {
    const installed = render("not_installed", "unknown", "en").replaceAll("&#x27;", "'");
    expect(installed).toContain("Claude Code isn't installed on this computer. To install it, run irm https://claude.ai/install.ps1 | iex in PowerShell, run claude auth login and sign in to your account to use the tutor.");
    expect(installed).toContain('<a href="#/configuracoes?provedor=claude">See how to connect</a>');
    const signedOut = render("available", "not_logged_in", "en").replaceAll("&#x27;", "'");
    expect(signedOut).toContain("Claude isn't connected yet. Sign in to your account to use the tutor.");
    expect(signedOut).toContain(">See how to connect</a>");
  });

  it("não aparece com login conectado, login não confirmado ou enquanto o catálogo carrega", () => {
    expect(render("available", "logged_in")).toBe("");
    expect(render("available", "unknown")).toBe("");
    expect(render("available", null)).toBe("");
  });
});
