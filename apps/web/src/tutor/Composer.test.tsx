import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Composer } from "./Composer.tsx";

function render(running: boolean) {
  return renderToStaticMarkup(
    <Composer initialDraft="" running={running} onSend={() => {}} onStop={() => {}}>
      <span>filho</span>
    </Composer>,
  );
}

describe("Composer", () => {
  it("renderiza um textarea de uma linha com os filhos e a dica de teclas", () => {
    const html = render(false);
    expect(html).toContain("<textarea");
    expect(html).toContain('rows="1"');
    expect(html).toContain("<span>filho</span>");
    expect(html).toContain("Shift Enter");
  });

  it("troca enviar por parar enquanto responde", () => {
    expect(render(false)).toContain('aria-label="Enviar"');
    expect(render(true)).toContain('aria-label="Parar"');
  });
});
