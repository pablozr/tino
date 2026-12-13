import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Composer } from "./Composer.tsx";

const flagState = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("../flags.ts", () => ({ flags: flagState }));

afterEach(() => {
  flagState.enginePicker = true;
});

function render(running: boolean) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Composer initialDraft="" running={running} onSend={() => {}} onStop={() => {}} />
    </QueryClientProvider>,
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
