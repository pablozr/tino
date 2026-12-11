import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ErrorState } from "./ErrorState.tsx";

describe("ErrorState", () => {
  it("mostra a frase, o botão de tentar de novo e a volta ao Hoje", () => {
    const html = renderToStaticMarkup(<ErrorState message="Não foi possível abrir esta aula." onRetry={() => {}} todayHref="#/hoje" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Não foi possível abrir esta aula.");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain('href="#/hoje"');
    expect(html).toContain("Voltar ao Hoje");
  });

  it("sem todayHref, não oferece a volta ao Hoje", () => {
    const html = renderToStaticMarkup(<ErrorState message="Falhou." onRetry={() => {}} />);
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("Voltar ao Hoje");
  });

  it("o botão chama onRetry", () => {
    let calls = 0;
    const element = ErrorState({ message: "Falhou.", onRetry: () => calls++ });
    const actions = element.props.children[1];
    actions.props.children[0].props.onClick();
    expect(calls).toBe(1);
  });
});
