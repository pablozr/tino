// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ErrorState } from "./ErrorState.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ErrorState", () => {
  it("mostra a frase, o botão de tentar de novo e a volta ao Hoje", () => {
    const html = renderToStaticMarkup(<ErrorState message="Não foi possível abrir esta aula." onRetry={() => {}} todayHref="#/hoje" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Não foi possível abrir esta aula.");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain('href="#/hoje"');
    expect(html).toContain("Voltar ao Hoje");
  });

  it("em inglês, traduz as duas ações", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <ErrorState message="Couldn't open this lesson." onRetry={() => {}} todayHref="#/hoje" />
      </LanguageContext>,
    );
    expect(html).toContain(">Try again</button>");
    expect(html).toContain(">Back to Today</a>");
  });

  it("sem todayHref, não oferece a volta ao Hoje", () => {
    const html = renderToStaticMarkup(<ErrorState message="Falhou." onRetry={() => {}} />);
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("Voltar ao Hoje");
  });

  it("o botão chama onRetry", () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const onRetry = vi.fn();
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(<ErrorState message="Falhou." onRetry={onRetry} />));
    act(() => host.querySelector("button")?.click());
    expect(onRetry).toHaveBeenCalledOnce();
    act(() => root.unmount());
  });
});
