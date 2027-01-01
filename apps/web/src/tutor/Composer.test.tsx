import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { Composer } from "./Composer.tsx";

const flagState = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("../flags.ts", () => ({ flags: flagState }));

afterEach(() => {
  flagState.enginePicker = true;
});

function render(running: boolean, language: "pt" | "en" = "pt") {
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={new QueryClient()}>
        <Composer initialDraft="" running={running} onSend={() => {}} onStop={() => {}} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

// Card 250: o seletor vem ligado por padrão; a caixa é a mesma com a flag ligada ou desligada.
describe.each([true, false])("Composer (enginePicker %s)", (picker) => {
  it("renderiza um textarea de uma linha com a dica de teclas", () => {
    flagState.enginePicker = picker;
    const html = render(false);
    expect(html).toContain("<textarea");
    expect(html).toContain('rows="1"');
    expect(html).toContain("Shift Enter");
  });

  it("troca enviar por parar enquanto responde", () => {
    flagState.enginePicker = picker;
    expect(render(false)).toContain('aria-label="Enviar"');
    expect(render(true)).toContain('aria-label="Parar"');
  });
});

describe("Composer em inglês", () => {
  it("mostra o campo, as dicas de teclado e os botões em inglês", () => {
    flagState.enginePicker = false;
    const html = render(false, "en");
    expect(html).toContain('placeholder="Say what you want to study or paste a link"');
    expect(html).toContain('aria-label="Message"');
    expect(html).toContain('aria-label="Send"');
    expect(html).toContain("send</span>");
    expect(html).toContain("new line</span>");
    // A dica do Esc só aparece quando há resposta para parar.
    expect(html).not.toContain("stop</span>");
    const running = render(true, "en");
    expect(running).toContain("stop</span>");
    expect(running).toContain('aria-label="Stop"');
    expect(html).not.toContain('aria-label="Mensagem"');
    expect(html).not.toContain("nova linha");
  });
});
