import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Composer } from "./Composer.tsx";

function render(running: boolean) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Composer initialDraft="" running={running} onSend={() => {}} onStop={() => {}} />
    </QueryClientProvider>,
  );
}

describe("Composer", () => {
  it("renderiza um textarea de uma linha com a dica de teclas", () => {
    const html = render(false);
    expect(html).toContain("<textarea");
    expect(html).toContain('rows="1"');
    expect(html).toContain("Shift Enter");
  });

  it("troca enviar por parar enquanto responde", () => {
    expect(render(false)).toContain('aria-label="Enviar"');
    expect(render(true)).toContain('aria-label="Parar"');
  });
});
